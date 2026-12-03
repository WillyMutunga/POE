<?php
namespace App\Controllers;

use App\Utils\Database;
use App\Auth\JwtService;
use PDO;

class CertificateController {
    private static function getAuthenticatedUser(): ?array {
        $authHeader = $_SERVER['HTTP_AUTHORIZATION'] ?? '';
        if (!preg_match('/Bearer\s(\S+)/', $authHeader, $matches)) {
            // Check query param token for direct PDF download links
            $token = $_GET['token'] ?? '';
            return $token ? JwtService::decode($token) : null;
        }
        return JwtService::decode($matches[1]);
    }

    public static function listCertificates(): void {
        $user = self::getAuthenticatedUser();
        if (!$user) {
            http_response_code(401);
            echo json_encode(['detail' => 'Authentication credentials were not provided.']);
            return;
        }

        $db = Database::getConnection();
        $sql = 'SELECT * FROM academic_certificate';
        $params = [];

        if ($user['role'] === 'STUDENT') {
            $sql .= ' WHERE student_id = ? OR registration_no = ?';
            $params[] = $user['user_id'];
            $params[] = $user['username'];
        }

        $sql .= ' ORDER BY created_at DESC';
        $stmt = $db->prepare($sql);
        $stmt->execute($params);
        $certs = $stmt->fetchAll();

        foreach ($certs as &$c) {
            $c['modules_covered'] = json_decode($c['modules_covered'] ?? '[]', true);
        }

        echo json_encode($certs);
    }

    public static function getTemplate(): void {
        $db = Database::getConnection();
        $stmt = $db->query('SELECT * FROM academic_certificatetemplate LIMIT 1');
        $template = $stmt->fetch();
        echo json_encode($template ?: []);
    }

    public static function saveTemplate(?int $id = null): void {
        $user = self::getAuthenticatedUser();
        if (!$user || !in_array($user['role'] ?? '', ['ADMIN', 'MANAGER', 'DIRECTOR'], true)) {
            http_response_code(403);
            echo json_encode(['detail' => 'Admin permission required.']);
            return;
        }

        $input = json_decode(file_get_contents('php://input'), true) ?: $_POST;
        $db = Database::getConnection();

        if (!$id) {
            $existing = $db->query('SELECT id FROM academic_certificatetemplate LIMIT 1')->fetch();
            if ($existing) {
                $id = (int)$existing['id'];
            }
        }

        $allowed = [
            'college_name', 'college_motto', 'title', 'logo', 'signature_left_label',
            'signature_right_label', 'logo_size', 'college_name_font_size', 'title_font_size',
            'student_name_font_size', 'award_title_font_size', 'modules_font_size',
            'spacing_multiplier', 'primary_color', 'accent_color', 'footer_text'
        ];

        $cols = $db->query('DESCRIBE academic_certificatetemplate')->fetchAll(PDO::FETCH_COLUMN);
        $fields = [];
        $params = [];
        foreach ($allowed as $key) {
            if (array_key_exists($key, $input) && in_array($key, $cols, true)) {
                $fields[$key] = $input[$key];
            }
        }

        if ($id) {
            if (!empty($fields)) {
                $sets = [];
                foreach ($fields as $k => $v) {
                    $sets[] = "`{$k}` = ?";
                    $params[] = $v;
                }
                $params[] = $id;
                $db->prepare('UPDATE academic_certificatetemplate SET ' . implode(', ', $sets) . ' WHERE id = ?')->execute($params);
            }
        } else {
            if (empty($fields)) {
                $fields = ['college_name' => 'HEADWAY COLLEGE OF PROFESSIONAL STUDIES', 'title' => 'Certificate of Competence'];
            }
            $colNames = array_map(fn($k) => "`{$k}`", array_keys($fields));
            $placeholders = array_fill(0, count($fields), '?');
            $db->prepare('INSERT INTO academic_certificatetemplate (' . implode(', ', $colNames) . ') VALUES (' . implode(', ', $placeholders) . ')')
               ->execute(array_values($fields));
            $id = (int)$db->lastInsertId();
        }

        $stmt = $db->prepare('SELECT * FROM academic_certificatetemplate WHERE id = ? LIMIT 1');
        $stmt->execute([$id]);
        echo json_encode($stmt->fetch() ?: []);
    }

    public static function createCertificate(): void {
        $user = self::getAuthenticatedUser();
        if (!$user || !in_array($user['role'] ?? '', ['ADMIN', 'MANAGER', 'DIRECTOR'], true)) {
            http_response_code(403);
            echo json_encode(['detail' => 'Admin permission required.']);
            return;
        }

        $input = json_decode(file_get_contents('php://input'), true) ?: $_POST;
        $studentId = !empty($input['student']) ? (int)$input['student'] : null;
        $certRefNo = trim($input['cert_ref_no'] ?? '');
        $regNo = trim($input['registration_no'] ?? '');
        $studentName = trim($input['student_name'] ?? '');
        $awardTitle = trim($input['award_title'] ?? '');
        $modules = json_encode($input['modules_covered'] ?? []);
        $dateEarned = $input['date_earned'] ?? date('Y-m-d');
        $printDate = $input['print_date'] ?? date('Y-m-d');
        $qrText = trim($input['qr_code_text'] ?? "https://poe.headwaycollege.ac.ke/verify/{$certRefNo}");

        if (!$certRefNo || !$regNo || !$studentName) {
            http_response_code(400);
            echo json_encode(['detail' => 'Student name, registration number, and reference number are required.']);
            return;
        }

        $db = Database::getConnection();
        $stmt = $db->prepare('INSERT INTO academic_certificate 
            (student_id, cert_ref_no, registration_no, student_name, award_title, modules_covered, date_earned, print_date, qr_code_text, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, NOW())');
        $stmt->execute([$studentId, $certRefNo, $regNo, $studentName, $awardTitle, $modules, $dateEarned, $printDate, $qrText]);
        $newId = (int)$db->lastInsertId();

        $out = $db->prepare('SELECT * FROM academic_certificate WHERE id = ? LIMIT 1');
        $out->execute([$newId]);
        $cert = $out->fetch();
        if ($cert) {
            $cert['modules_covered'] = json_decode($cert['modules_covered'] ?? '[]', true);
        }
        http_response_code(201);
        echo json_encode($cert ?: ['id' => $newId]);
    }

    public static function issueShortCourseCertificates(int $courseId): void {
        $user = self::getAuthenticatedUser();
        if (!$user) {
            http_response_code(401);
            echo json_encode(['detail' => 'Authentication credentials were not provided.']);
            return;
        }

        $db = Database::getConnection();
        AcademicController::ensureShortCourseTable($db);

        $cStmt = $db->prepare('SELECT * FROM academic_course WHERE id = ? LIMIT 1');
        $cStmt->execute([$courseId]);
        $course = $cStmt->fetch();
        if (!$course) {
            http_response_code(404);
            echo json_encode(['detail' => 'Course not found.']);
            return;
        }

        $role = $user['role'] ?? '';
        $uid = (int)($user['user_id'] ?? $user['id'] ?? 0);
        if (!in_array($role, ['ADMIN', 'MANAGER', 'DIRECTOR'], true) && (int)($course['instructor_id'] ?? 0) !== $uid) {
            http_response_code(403);
            echo json_encode(['detail' => 'Permission required to issue certificates for this course.']);
            return;
        }

        $uStmt = $db->prepare('SELECT name FROM academic_unit WHERE course_id = ? ORDER BY code ASC');
        $uStmt->execute([$courseId]);
        $unitNames = $uStmt->fetchAll(PDO::FETCH_COLUMN) ?: [];
        $modulesJson = json_encode(!empty($unitNames) ? $unitNames : [$course['name']]);
        $awardTitle = 'Certificate of Completion in ' . $course['name'];

        $sStmt = $db->prepare("SELECT DISTINCT u.id, u.first_name, u.last_name, u.username, u.registration_number, u.cdacc_registration_number
                               FROM users_user u
                               WHERE u.role = 'STUDENT' AND (
                                 u.id IN (SELECT student_id FROM academic_shortcourse_enrollment WHERE course_id = ?)
                                 OR u.course_id = ?
                               )");
        $sStmt->execute([$courseId, $courseId]);
        $students = $sStmt->fetchAll() ?: [];

        $issued = 0;
        $today = date('Y-m-d');
        foreach ($students as $st) {
            $sid = (int)$st['id'];
            $chk = $db->prepare('SELECT id FROM academic_certificate WHERE student_id = ? AND award_title = ? LIMIT 1');
            $chk->execute([$sid, $awardTitle]);
            if ($chk->fetch()) continue;

            $refNo = sprintf('HCPS-SC-%d-%d', $courseId, $sid);
            $regNo = trim((string)($st['cdacc_registration_number'] ?? '')) ?: (trim((string)($st['registration_number'] ?? '')) ?: $st['username']);
            $name = trim(($st['first_name'] ?? '') . ' ' . ($st['last_name'] ?? '')) ?: $st['username'];
            $qr = "https://poe.headwaycollege.ac.ke/verify/{$refNo}";

            $ins = $db->prepare('INSERT INTO academic_certificate (student_id, cert_ref_no, registration_no, student_name, award_title, modules_covered, date_earned, print_date, qr_code_text, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, NOW())');
            $ins->execute([$sid, $refNo, $regNo, $name, $awardTitle, $modulesJson, $today, $today, $qr]);
            $issued++;
        }

        echo json_encode(['status' => 'success', 'issued_count' => $issued, 'total_students' => count($students)]);
    }

    public static function updateCertificate(int $id): void {
        $user = self::getAuthenticatedUser();
        if (!$user || !in_array($user['role'] ?? '', ['ADMIN', 'MANAGER', 'DIRECTOR'], true)) {
            http_response_code(403);
            echo json_encode(['detail' => 'Admin permission required.']);
            return;
        }

        $input = json_decode(file_get_contents('php://input'), true) ?: $_POST;
        $db = Database::getConnection();

        $fields = [];
        $params = [];
        if (array_key_exists('student', $input)) { $fields[] = 'student_id = ?'; $params[] = !empty($input['student']) ? (int)$input['student'] : null; }
        if (isset($input['cert_ref_no'])) { $fields[] = 'cert_ref_no = ?'; $params[] = trim($input['cert_ref_no']); }
        if (isset($input['registration_no'])) { $fields[] = 'registration_no = ?'; $params[] = trim($input['registration_no']); }
        if (isset($input['student_name'])) { $fields[] = 'student_name = ?'; $params[] = trim($input['student_name']); }
        if (isset($input['award_title'])) { $fields[] = 'award_title = ?'; $params[] = trim($input['award_title']); }
        if (isset($input['modules_covered'])) { $fields[] = 'modules_covered = ?'; $params[] = json_encode($input['modules_covered']); }
        if (isset($input['date_earned'])) { $fields[] = 'date_earned = ?'; $params[] = $input['date_earned']; }
        if (isset($input['print_date'])) { $fields[] = 'print_date = ?'; $params[] = $input['print_date']; }
        if (isset($input['qr_code_text'])) { $fields[] = 'qr_code_text = ?'; $params[] = trim($input['qr_code_text']); }

        if (!empty($fields)) {
            $params[] = $id;
            $db->prepare('UPDATE academic_certificate SET ' . implode(', ', $fields) . ' WHERE id = ?')->execute($params);
        }

        $out = $db->prepare('SELECT * FROM academic_certificate WHERE id = ? LIMIT 1');
        $out->execute([$id]);
        $cert = $out->fetch();
        if ($cert) {
            $cert['modules_covered'] = json_decode($cert['modules_covered'] ?? '[]', true);
        }
        echo json_encode($cert ?: []);
    }

    public static function deleteCertificate(int $id): void {
        $user = self::getAuthenticatedUser();
        if (!$user || !in_array($user['role'] ?? '', ['ADMIN', 'MANAGER', 'DIRECTOR'], true)) {
            http_response_code(403);
            echo json_encode(['detail' => 'Admin permission required.']);
            return;
        }

        $db = Database::getConnection();
        $db->prepare('DELETE FROM academic_certificate WHERE id = ?')->execute([$id]);
        http_response_code(204);
    }

    public static function downloadPdf(int $id): void {
        $user = self::getAuthenticatedUser();
        if (!$user) {
            http_response_code(401);
            echo json_encode(['detail' => 'Authentication credentials were not provided.']);
            return;
        }

        $db = Database::getConnection();
        $stmt = $db->prepare('SELECT * FROM academic_certificate WHERE id = ?');
        $stmt->execute([$id]);
        $cert = $stmt->fetch();

        if (!$cert) {
            http_response_code(404);
            echo json_encode(['detail' => 'Certificate not found.']);
            return;
        }

        $tStmt = $db->query('SELECT * FROM academic_certificatetemplate LIMIT 1');
        $template = $tStmt->fetch() ?: [];

        // Generate printable HTML Certificate (which renders in browser or exports to PDF)
        $cert['modules_covered'] = json_decode($cert['modules_covered'] ?? '[]', true);
        
        header('Content-Type: text/html; charset=UTF-8');
        echo self::renderCertificateHtml($cert, $template);
    }

    private static function renderCertificateHtml(array $cert, array $template): string {
        $college = htmlspecialchars($template['college_name'] ?? 'HEADWAY COLLEGE OF PROFESSIONAL STUDIES');
        $motto = htmlspecialchars($template['college_motto'] ?? 'Learning for Global Relevance');
        $title = htmlspecialchars($template['title'] ?? 'Certificate of Competence');
        $student = htmlspecialchars($cert['student_name'] ?? '');
        $award = htmlspecialchars($cert['award_title'] ?? '');
        $regNo = htmlspecialchars($cert['registration_no'] ?? '');
        $refNo = htmlspecialchars($cert['cert_ref_no'] ?? '');
        $date = htmlspecialchars($cert['date_earned'] ?? '');
        $modules = $cert['modules_covered'] ?? [];

        $modulesHtml = '';
        foreach ($modules as $m) {
            $modulesHtml .= '<li>' . htmlspecialchars($m) . '</li>';
        }

        return <<<HTML
<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <title>Certificate - {$refNo}</title>
    <style>
        @page { size: A4 portrait; margin: 0; }
        body { margin: 0; padding: 40px; font-family: 'Times New Roman', serif; background: #fff; color: #1e293b; display: flex; justify-content: center; }
        .cert-container { width: 595pt; height: 842pt; border: 8px solid #0000FE; padding: 25px; box-sizing: border-box; position: relative; text-align: center; }
        .cert-inner { border: 2px solid #dc2626; height: 100%; padding: 30px; box-sizing: border-box; }
        .college-title { font-size: 22pt; font-weight: bold; color: #0000FE; margin: 10px 0 0; text-transform: uppercase; }
        .motto { font-size: 11pt; font-style: italic; color: #64748b; margin-bottom: 25px; }
        .cert-title { font-size: 26pt; font-weight: bold; color: #dc2626; margin: 20px 0; text-transform: uppercase; }
        .certify-text { font-size: 12pt; margin: 10px 0; }
        .student-name { font-size: 24pt; font-weight: bold; color: #0f172a; border-bottom: 2px solid #cbd5e1; display: inline-block; padding: 5px 40px; margin: 10px 0; }
        .award-title { font-size: 15pt; font-weight: bold; color: #0000FE; margin: 15px 0; }
        .modules-box { margin: 25px auto; max-width: 450px; text-align: left; }
        .modules-box h4 { font-size: 11pt; margin-bottom: 5px; text-transform: uppercase; color: #475569; }
        .modules-box ul { font-size: 10pt; column-count: 2; margin: 0; padding-left: 20px; }
        .footer-row { position: absolute; bottom: 50px; left: 55px; right: 55px; display: flex; justify-content: space-between; font-size: 10pt; }
        .sig-block { border-top: 1px solid #94a3b8; width: 140px; padding-top: 5px; text-align: center; }
    </style>
</head>
<body onload="window.print()">
    <div class="cert-container">
        <div class="cert-inner">
            <div class="college-title">{$college}</div>
            <div class="motto">"{$motto}"</div>
            <div class="cert-title">{$title}</div>
            <div class="certify-text">This is to Certify that</div>
            <div class="student-name">{$student}</div>
            <div class="certify-text">Registration No: <strong>{$regNo}</strong></div>
            <div class="certify-text">Has completed and passed all prescribed modules for the award of:</div>
            <div class="award-title">{$award}</div>
            
            <div class="modules-box">
                <h4>Modules Covered:</h4>
                <ul>{$modulesHtml}</ul>
            </div>

            <div class="footer-row">
                <div class="sig-block">Principal</div>
                <div>Ref: <strong>{$refNo}</strong><br>Date: {$date}</div>
                <div class="sig-block">Director of Studies</div>
            </div>
        </div>
    </div>
</body>
</html>
HTML;
    }
}
