<?php
namespace App\Controllers;

use App\Utils\Database;
use App\Auth\JwtService;
use PDO;

class ExamController {
    private static function getAuthenticatedUser(): ?array {
        $authHeader = $_SERVER['HTTP_AUTHORIZATION'] ?? '';
        if (!preg_match('/Bearer\s(\S+)/', $authHeader, $matches)) {
            return null;
        }
        return JwtService::decode($matches[1]);
    }

    public static function listOnlineExams(): void {
        $user = self::getAuthenticatedUser();
        $db = Database::getConnection();
        $isAdmin = $user && in_array($user['role'] ?? '', ['ADMIN', 'MANAGER', 'DIRECTOR'], true);

        $sql = $isAdmin
            ? 'SELECT e.*, (SELECT COUNT(*) FROM academic_onlineexamattendance a WHERE a.exam_id = e.id) as attendance_count FROM academic_onlineexam e ORDER BY e.id DESC'
            : 'SELECT id, title, class_name, duration_minutes, is_active, created_at FROM academic_onlineexam WHERE is_active = 1 ORDER BY id DESC';

        $rows = $db->query($sql)->fetchAll() ?: [];
        foreach ($rows as &$r) {
            $r['id'] = (int)$r['id'];
            $r['duration_minutes'] = (int)($r['duration_minutes'] ?? 60);
            $r['is_active'] = (bool)($r['is_active'] ?? true);
            if (isset($r['questions'])) {
                $r['questions'] = json_decode($r['questions'] ?? '[]', true) ?: [];
            }
            if (isset($r['attendance_count'])) {
                $r['attendance_count'] = (int)$r['attendance_count'];
            }
        }
        echo json_encode($rows);
    }

    public static function myPending(): void {
        $user = self::getAuthenticatedUser();
        if (!$user) {
            http_response_code(401);
            echo json_encode(['detail' => 'Authentication credentials were not provided.']);
            return;
        }

        $db = Database::getConnection();
        $stmt = $db->query('SELECT id, title, class_name, duration_minutes, is_active, created_at 
                            FROM academic_onlineexam WHERE is_active = 1 ORDER BY id DESC');
        echo json_encode($stmt->fetchAll() ?: []);
    }

    public static function getExamDetails(int $id): void {
        $db = Database::getConnection();
        $stmt = $db->prepare('SELECT * FROM academic_onlineexam WHERE id = ? LIMIT 1');
        $stmt->execute([$id]);
        $exam = $stmt->fetch();

        if (!$exam) {
            http_response_code(404);
            echo json_encode(['detail' => 'Online exam not found.']);
            return;
        }

        $exam['questions'] = json_decode($exam['questions'] ?? '[]', true);
        echo json_encode($exam);
    }

    public static function submitExam(int $id): void {
        $user = self::getAuthenticatedUser();
        if (!$user) {
            http_response_code(401);
            echo json_encode(['detail' => 'Authentication credentials were not provided.']);
            return;
        }

        $input = json_decode(file_get_contents('php://input'), true);
        $answers = $input['answers'] ?? [];

        $db = Database::getConnection();
        $stmt = $db->prepare('SELECT * FROM academic_onlineexam WHERE id = ?');
        $stmt->execute([$id]);
        $exam = $stmt->fetch();

        if (!$exam) {
            http_response_code(404);
            echo json_encode(['detail' => 'Exam not found.']);
            return;
        }

        $questions = json_decode($exam['questions'] ?? '[]', true);
        $totalQuestions = count($questions);
        $correctCount = 0;

        foreach ($questions as $idx => $q) {
            $studentAnswer = $answers[(string)$idx] ?? $answers[$idx] ?? null;
            if ($studentAnswer !== null && (int)$studentAnswer === (int)($q['correct_option_index'] ?? -1)) {
                $correctCount++;
            }
        }

        $score = $totalQuestions > 0 ? round(($correctCount / $totalQuestions) * 100, 2) : 0;
        $regNo = $user['username']; // or student registration_number

        $attStmt = $db->prepare('REPLACE INTO academic_onlineexamattendance 
            (exam_id, student_reg_no, has_started, started_at, has_submitted, submitted_at, score, answers)
            VALUES (?, ?, 1, NOW(), 1, NOW(), ?, ?)');
        $attStmt->execute([$id, $regNo, $score, json_encode($answers)]);

        echo json_encode([
            'status' => 'success',
            'score' => $score,
            'correct_count' => $correctCount,
            'total_questions' => $totalQuestions
        ]);
    }

    public static function createOnlineExam(): void {
        $user = self::getAuthenticatedUser();
        if (!$user || !in_array($user['role'] ?? '', ['ADMIN', 'MANAGER', 'DIRECTOR'], true)) {
            http_response_code(403);
            echo json_encode(['detail' => 'Admin permission required.']);
            return;
        }

        $input = json_decode(file_get_contents('php://input'), true) ?: $_POST;
        $title = trim($input['title'] ?? '');
        $className = trim($input['class_name'] ?? '');
        $duration = (int)($input['duration_minutes'] ?? 60);
        $isActive = isset($input['is_active']) ? (int)(bool)$input['is_active'] : 1;
        $questions = json_encode($input['questions'] ?? []);

        if (!$title) {
            http_response_code(400);
            echo json_encode(['detail' => 'Exam title is required.']);
            return;
        }

        $db = Database::getConnection();
        $stmt = $db->prepare('INSERT INTO academic_onlineexam (title, class_name, duration_minutes, is_active, questions, created_at) VALUES (?, ?, ?, ?, ?, NOW())');
        $stmt->execute([$title, $className, $duration, $isActive, $questions]);
        $newId = (int)$db->lastInsertId();

        http_response_code(201);
        echo json_encode([
            'id' => $newId,
            'title' => $title,
            'class_name' => $className,
            'duration_minutes' => $duration,
            'is_active' => (bool)$isActive,
            'questions' => json_decode($questions, true),
        ]);
    }

    public static function updateOnlineExam(int $id): void {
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
        if (isset($input['title'])) { $fields[] = 'title = ?'; $params[] = trim($input['title']); }
        if (isset($input['class_name'])) { $fields[] = 'class_name = ?'; $params[] = trim($input['class_name']); }
        if (isset($input['duration_minutes'])) { $fields[] = 'duration_minutes = ?'; $params[] = (int)$input['duration_minutes']; }
        if (isset($input['is_active'])) { $fields[] = 'is_active = ?'; $params[] = (int)(bool)$input['is_active']; }
        if (isset($input['questions'])) { $fields[] = 'questions = ?'; $params[] = json_encode($input['questions']); }

        if (!empty($fields)) {
            $params[] = $id;
            $db->prepare('UPDATE academic_onlineexam SET ' . implode(', ', $fields) . ' WHERE id = ?')->execute($params);
        }

        self::getExamDetails($id);
    }

    public static function deleteOnlineExam(int $id): void {
        $user = self::getAuthenticatedUser();
        if (!$user || !in_array($user['role'] ?? '', ['ADMIN', 'MANAGER', 'DIRECTOR'], true)) {
            http_response_code(403);
            echo json_encode(['detail' => 'Admin permission required.']);
            return;
        }

        $db = Database::getConnection();
        $db->prepare('DELETE FROM academic_onlineexamattendance WHERE exam_id = ?')->execute([$id]);
        $db->prepare('DELETE FROM academic_onlineexam WHERE id = ?')->execute([$id]);
        http_response_code(204);
    }

    public static function listAttendance(int $id): void {
        $user = self::getAuthenticatedUser();
        if (!$user) {
            http_response_code(401);
            echo json_encode(['detail' => 'Authentication credentials were not provided.']);
            return;
        }

        $db = Database::getConnection();
        $stmt = $db->prepare('SELECT a.*, u.first_name, u.last_name, u.username
                              FROM academic_onlineexamattendance a
                              LEFT JOIN users_user u ON (u.registration_number = a.student_reg_no OR u.username = a.student_reg_no)
                              WHERE a.exam_id = ? ORDER BY a.id DESC');
        $stmt->execute([$id]);
        $rows = $stmt->fetchAll() ?: [];
        foreach ($rows as &$r) {
            $r['id'] = (int)$r['id'];
            $r['exam'] = (int)$r['exam_id'];
            $r['has_started'] = (bool)$r['has_started'];
            $r['has_submitted'] = (bool)$r['has_submitted'];
            $r['score'] = $r['score'] !== null ? (float)$r['score'] : null;
            $r['student_name'] = trim(($r['first_name'] ?? '') . ' ' . ($r['last_name'] ?? '')) ?: ($r['username'] ?? $r['student_reg_no']);
        }
        echo json_encode($rows);
    }

    public static function addAttendance(int $id): void {
        $user = self::getAuthenticatedUser();
        if (!$user || !in_array($user['role'] ?? '', ['ADMIN', 'MANAGER', 'DIRECTOR'], true)) {
            http_response_code(403);
            echo json_encode(['detail' => 'Admin permission required.']);
            return;
        }

        $input = json_decode(file_get_contents('php://input'), true) ?: $_POST;
        $regNos = $input['registration_numbers'] ?? [];
        if (!empty($input['student_reg_no'])) {
            $regNos[] = $input['student_reg_no'];
        }

        $db = Database::getConnection();
        foreach ($regNos as $regNo) {
            $regNo = trim((string)$regNo);
            if (!$regNo) continue;
            $chk = $db->prepare('SELECT id FROM academic_onlineexamattendance WHERE exam_id = ? AND student_reg_no = ? LIMIT 1');
            $chk->execute([$id, $regNo]);
            if (!$chk->fetch()) {
                $db->prepare('INSERT INTO academic_onlineexamattendance (exam_id, student_reg_no, has_started, has_submitted, answers) VALUES (?, ?, 0, 0, "[]")')
                   ->execute([$id, $regNo]);
            }
        }

        echo json_encode(['status' => 'success']);
    }

    public static function removeAttendance(int $id): void {
        $user = self::getAuthenticatedUser();
        if (!$user || !in_array($user['role'] ?? '', ['ADMIN', 'MANAGER', 'DIRECTOR'], true)) {
            http_response_code(403);
            echo json_encode(['detail' => 'Admin permission required.']);
            return;
        }

        $regNo = trim($_GET['student_reg_no'] ?? '');
        if (!$regNo) {
            $input = json_decode(file_get_contents('php://input'), true) ?: [];
            $regNo = trim($input['student_reg_no'] ?? '');
        }

        if ($regNo) {
            $db = Database::getConnection();
            $db->prepare('DELETE FROM academic_onlineexamattendance WHERE exam_id = ? AND student_reg_no = ?')
               ->execute([$id, $regNo]);
        }

        echo json_encode(['status' => 'success']);
    }

    public static function startExam(int $id): void {
        $user = self::getAuthenticatedUser();
        if (!$user) {
            http_response_code(401);
            echo json_encode(['detail' => 'Authentication credentials were not provided.']);
            return;
        }

        $db = Database::getConnection();
        $uStmt = $db->prepare('SELECT registration_number, username FROM users_user WHERE id = ? LIMIT 1');
        $uStmt->execute([(int)($user['user_id'] ?? 0)]);
        $uRow = $uStmt->fetch();
        $regNo = $uRow['registration_number'] ?: ($uRow['username'] ?? $user['username']);

        $chk = $db->prepare('SELECT id, has_started, started_at, has_submitted FROM academic_onlineexamattendance WHERE exam_id = ? AND (student_reg_no = ? OR student_reg_no = ?) LIMIT 1');
        $chk->execute([$id, $regNo, $user['username']]);
        $att = $chk->fetch();

        if ($att) {
            if (!$att['has_started']) {
                $db->prepare('UPDATE academic_onlineexamattendance SET has_started = 1, started_at = NOW() WHERE id = ?')->execute([$att['id']]);
            }
        } else {
            $db->prepare('INSERT INTO academic_onlineexamattendance (exam_id, student_reg_no, has_started, started_at, has_submitted, answers) VALUES (?, ?, 1, NOW(), 0, "[]")')
               ->execute([$id, $regNo]);
        }

        echo json_encode(['status' => 'started']);
    }
}
