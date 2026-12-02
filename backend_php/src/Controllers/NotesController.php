<?php
namespace App\Controllers;

use App\Utils\Database;
use App\Auth\JwtService;
use PDO;

class NotesController {
    private static function getAuthenticatedUser(): ?array {
        $authHeader = $_SERVER['HTTP_AUTHORIZATION'] ?? '';
        if (!preg_match('/Bearer\s(\S+)/', $authHeader, $matches)) {
            return null;
        }
        return JwtService::decode($matches[1]);
    }

    public static function ensureNotesSchema(PDO $db): void {
        AcademicController::ensureShortCourseTable($db);
        $db->exec("CREATE TABLE IF NOT EXISTS academic_studynote (
            id INT AUTO_INCREMENT PRIMARY KEY,
            title VARCHAR(255) NOT NULL,
            description TEXT NULL,
            course_id INT NULL,
            semester_id INT NULL,
            unit_id INT NULL,
            created_by_id INT NULL,
            source_type VARCHAR(30) NOT NULL DEFAULT 'AI',
            source_pdf_path VARCHAR(500) NULL,
            is_published TINYINT(1) NOT NULL DEFAULT 1,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
            updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");

        $db->exec("CREATE TABLE IF NOT EXISTS academic_studynote_section (
            id INT AUTO_INCREMENT PRIMARY KEY,
            note_id INT NOT NULL,
            module_title VARCHAR(255) NOT NULL,
            section_title VARCHAR(255) NOT NULL,
            content LONGTEXT NOT NULL,
            quiz_json LONGTEXT NULL,
            sort_order INT NOT NULL DEFAULT 0,
            INDEX idx_note_sort (note_id, sort_order)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");

        try {
            $cols = $db->query('SHOW COLUMNS FROM academic_studynote_section')->fetchAll(PDO::FETCH_COLUMN);
            if (!in_array('quiz_json', $cols, true)) {
                $db->exec('ALTER TABLE academic_studynote_section ADD COLUMN quiz_json LONGTEXT NULL');
            }
        } catch (\Throwable $e) {}

        $db->exec("CREATE TABLE IF NOT EXISTS academic_studynote_progress (
            id INT AUTO_INCREMENT PRIMARY KEY,
            note_id INT NOT NULL,
            section_id INT NOT NULL,
            student_id INT NOT NULL,
            completed_at DATETIME DEFAULT CURRENT_TIMESTAMP,
            UNIQUE KEY uniq_student_section (student_id, section_id),
            INDEX idx_student_note (student_id, note_id)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
    }

    private static function canManageNote(?array $user, PDO $db, ?int $noteId = null, ?int $courseId = null): bool {
        if (!$user) return false;
        $role = $user['role'] ?? '';
        $uid = (int)($user['user_id'] ?? $user['id'] ?? 0);
        if (in_array($role, ['ADMIN', 'MANAGER', 'DIRECTOR'], true)) return true;
        if ($role !== 'INSTRUCTOR') return false;

        if ($noteId !== null) {
            $stmt = $db->prepare('SELECT n.created_by_id, c.instructor_id FROM academic_studynote n LEFT JOIN academic_course c ON n.course_id = c.id WHERE n.id = ? LIMIT 1');
            $stmt->execute([$noteId]);
            $row = $stmt->fetch();
            if ($row && ((int)$row['created_by_id'] === $uid || (int)$row['instructor_id'] === $uid)) {
                return true;
            }
            return false;
        }
        if ($courseId !== null && $courseId > 0) {
            $stmt = $db->prepare('SELECT instructor_id FROM academic_course WHERE id = ? LIMIT 1');
            $stmt->execute([$courseId]);
            return (int)$stmt->fetchColumn() === $uid;
        }
        return true;
    }

    public static function listNotes(): void {
        $user = self::getAuthenticatedUser();
        if (!$user) {
            http_response_code(401);
            echo json_encode(['detail' => 'Authentication credentials were not provided.']);
            return;
        }

        $db = Database::getConnection();
        self::ensureNotesSchema($db);

        $role = $user['role'] ?? '';
        $uid = (int)($user['user_id'] ?? $user['id'] ?? 0);

        if (in_array($role, ['ADMIN', 'MANAGER', 'DIRECTOR'], true)) {
            $sql = 'SELECT n.*, c.name as course_name, s.name as semester_name, u.name as unit_name, u.code as unit_code,
                    (SELECT COUNT(*) FROM academic_studynote_section sec WHERE sec.note_id = n.id) as total_sections
                    FROM academic_studynote n
                    LEFT JOIN academic_course c ON n.course_id = c.id
                    LEFT JOIN academic_semester s ON n.semester_id = s.id
                    LEFT JOIN academic_unit u ON n.unit_id = u.id
                    ORDER BY n.id DESC';
            $stmt = $db->query($sql);
        } elseif ($role === 'INSTRUCTOR') {
            $sql = 'SELECT n.*, c.name as course_name, s.name as semester_name, u.name as unit_name, u.code as unit_code,
                    (SELECT COUNT(*) FROM academic_studynote_section sec WHERE sec.note_id = n.id) as total_sections
                    FROM academic_studynote n
                    LEFT JOIN academic_course c ON n.course_id = c.id
                    LEFT JOIN academic_semester s ON n.semester_id = s.id
                    LEFT JOIN academic_unit u ON n.unit_id = u.id
                    WHERE n.created_by_id = ? OR c.instructor_id = ?
                    ORDER BY n.id DESC';
            $stmt = $db->prepare($sql);
            $stmt->execute([$uid, $uid]);
        } else {
            $uStmt = $db->prepare('SELECT course_id, semester_id FROM users_user WHERE id = ? LIMIT 1');
            $uStmt->execute([$uid]);
            $uRow = $uStmt->fetch() ?: [];
            $courseId = !empty($uRow['course_id']) ? (int)$uRow['course_id'] : 0;
            $semesterId = !empty($uRow['semester_id']) ? (int)$uRow['semester_id'] : 0;

            $sql = 'SELECT DISTINCT n.*, c.name as course_name, s.name as semester_name, un.name as unit_name, un.code as unit_code,
                    (SELECT COUNT(*) FROM academic_studynote_section sec WHERE sec.note_id = n.id) as total_sections,
                    (SELECT COUNT(*) FROM academic_studynote_progress p WHERE p.note_id = n.id AND p.student_id = ?) as completed_sections
                    FROM academic_studynote n
                    LEFT JOIN academic_course c ON n.course_id = c.id
                    LEFT JOIN academic_semester s ON n.semester_id = s.id
                    LEFT JOIN academic_unit un ON n.unit_id = un.id
                    WHERE n.is_published = 1
                      AND (
                        (n.unit_id IS NOT NULL AND (
                            n.unit_id IN (SELECT unit_id FROM academic_unitregistration WHERE student_id = ?)
                            OR (n.course_id = ? AND (n.semester_id IS NULL OR n.semester_id = ?))
                        ))
                        OR (n.unit_id IS NULL AND n.semester_id IS NOT NULL AND n.course_id = ? AND n.semester_id = ?)
                        OR (n.unit_id IS NULL AND n.semester_id IS NULL AND n.course_id = ?)
                        OR n.course_id IN (SELECT course_id FROM academic_shortcourse_enrollment WHERE student_id = ?)
                        OR (n.course_id IS NULL AND n.semester_id IS NULL AND n.unit_id IS NULL)
                      )
                    ORDER BY n.id DESC';
            $stmt = $db->prepare($sql);
            $stmt->execute([$uid, $uid, $courseId, $semesterId, $courseId, $semesterId, $courseId, $uid]);
        }

        $rows = $stmt->fetchAll() ?: [];
        foreach ($rows as &$r) {
            $r['id'] = (int)$r['id'];
            $r['course'] = !empty($r['course_id']) ? (int)$r['course_id'] : null;
            $r['semester'] = !empty($r['semester_id']) ? (int)$r['semester_id'] : null;
            $r['unit'] = !empty($r['unit_id']) ? (int)$r['unit_id'] : null;
            $r['is_published'] = (bool)$r['is_published'];
            $total = (int)($r['total_sections'] ?? 0);
            $completed = (int)($r['completed_sections'] ?? 0);
            $r['total_sections'] = $total;
            $r['completed_sections'] = $completed;
            $r['progress_percent'] = $total > 0 ? (int)round(($completed / $total) * 100) : 0;
        }
        echo json_encode($rows);
    }

    public static function getNote(int $id): void {
        $user = self::getAuthenticatedUser();
        if (!$user) {
            http_response_code(401);
            echo json_encode(['detail' => 'Authentication credentials were not provided.']);
            return;
        }

        $db = Database::getConnection();
        self::ensureNotesSchema($db);
        $uid = (int)($user['user_id'] ?? $user['id'] ?? 0);

        $stmt = $db->prepare('SELECT n.*, c.name as course_name, s.name as semester_name, u.name as unit_name, u.code as unit_code
                              FROM academic_studynote n
                              LEFT JOIN academic_course c ON n.course_id = c.id
                              LEFT JOIN academic_semester s ON n.semester_id = s.id
                              LEFT JOIN academic_unit u ON n.unit_id = u.id
                              WHERE n.id = ? LIMIT 1');
        $stmt->execute([$id]);
        $note = $stmt->fetch();
        if (!$note) {
            http_response_code(404);
            echo json_encode(['detail' => 'Study note not found.']);
            return;
        }

        $secStmt = $db->prepare('SELECT * FROM academic_studynote_section WHERE note_id = ? ORDER BY sort_order ASC, id ASC');
        $secStmt->execute([$id]);
        $sections = $secStmt->fetchAll() ?: [];
        foreach ($sections as &$sec) {
            $sec['id'] = (int)$sec['id'];
            $sec['note_id'] = (int)$sec['note_id'];
            $sec['sort_order'] = (int)$sec['sort_order'];
            $sec['quiz'] = !empty($sec['quiz_json']) ? (json_decode($sec['quiz_json'], true) ?: null) : null;
            unset($sec['quiz_json']);
        }

        $pStmt = $db->prepare('SELECT section_id FROM academic_studynote_progress WHERE note_id = ? AND student_id = ?');
        $pStmt->execute([$id, $uid]);
        $completedIds = array_map('intval', $pStmt->fetchAll(PDO::FETCH_COLUMN) ?: []);

        $total = count($sections);
        $completedCount = count($completedIds);

        $linkedExam = null;
        try {
            if (!empty($note['unit_id'])) {
                $exStmt = $db->prepare('SELECT id, title FROM academic_onlineexam WHERE is_active = 1 AND unit_id = ? ORDER BY id DESC LIMIT 1');
                $exStmt->execute([(int)$note['unit_id']]);
                $linkedExam = $exStmt->fetch() ?: null;
            } elseif (!empty($note['course_id'])) {
                $exStmt = $db->prepare('SELECT id, title FROM academic_onlineexam WHERE is_active = 1 AND course_id = ? ORDER BY id DESC LIMIT 1');
                $exStmt->execute([(int)$note['course_id']]);
                $linkedExam = $exStmt->fetch() ?: null;
            }
        } catch (\Throwable $e) {}

        $note['id'] = (int)$note['id'];
        $note['course'] = !empty($note['course_id']) ? (int)$note['course_id'] : null;
        $note['semester'] = !empty($note['semester_id']) ? (int)$note['semester_id'] : null;
        $note['unit'] = !empty($note['unit_id']) ? (int)$note['unit_id'] : null;
        $note['is_published'] = (bool)$note['is_published'];
        $note['sections'] = $sections;
        $note['completed_section_ids'] = $completedIds;
        $note['total_sections'] = $total;
        $note['completed_sections'] = $completedCount;
        $note['progress_percent'] = $total > 0 ? (int)round(($completedCount / $total) * 100) : 0;
        $note['linked_exam'] = $linkedExam ? ['id' => (int)$linkedExam['id'], 'title' => $linkedExam['title']] : null;

        echo json_encode($note);
    }

    public static function createNote(): void {
        $user = self::getAuthenticatedUser();
        $db = Database::getConnection();
        self::ensureNotesSchema($db);

        $input = json_decode(file_get_contents('php://input'), true) ?: $_POST;
        $courseId = !empty($input['course']) ? (int)$input['course'] : (!empty($input['course_id']) ? (int)$input['course_id'] : null);
        $semesterId = !empty($input['semester']) ? (int)$input['semester'] : (!empty($input['semester_id']) ? (int)$input['semester_id'] : null);
        $unitId = !empty($input['unit']) ? (int)$input['unit'] : (!empty($input['unit_id']) ? (int)$input['unit_id'] : null);

        if (!self::canManageNote($user, $db, null, $courseId)) {
            http_response_code(403);
            echo json_encode(['detail' => 'Permission required to create study notes.']);
            return;
        }

        $title = trim((string)($input['title'] ?? ''));
        $description = trim((string)($input['description'] ?? ''));
        $sourceType = trim((string)($input['source_type'] ?? 'AI'));
        $sourcePdfPath = trim((string)($input['source_pdf_path'] ?? '')) ?: null;
        $isPublished = isset($input['is_published']) ? (int)(bool)$input['is_published'] : 1;
        $sections = is_array($input['sections'] ?? null) ? $input['sections'] : [];
        $uid = (int)($user['user_id'] ?? $user['id'] ?? 0);

        if ($title === '') {
            http_response_code(400);
            echo json_encode(['detail' => 'Study note title is required.']);
            return;
        }

        $db->beginTransaction();
        try {
            $stmt = $db->prepare('INSERT INTO academic_studynote (title, description, course_id, semester_id, unit_id, created_by_id, source_type, source_pdf_path, is_published, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, NOW())');
            $stmt->execute([$title, $description, $courseId, $semesterId, $unitId, $uid, $sourceType, $sourcePdfPath, $isPublished]);
            $noteId = (int)$db->lastInsertId();

            $insSec = $db->prepare('INSERT INTO academic_studynote_section (note_id, module_title, section_title, content, quiz_json, sort_order) VALUES (?, ?, ?, ?, ?, ?)');
            foreach ($sections as $idx => $sec) {
                $modTitle = trim((string)($sec['module_title'] ?? 'Module 1')) ?: 'Module 1';
                $secTitle = trim((string)($sec['section_title'] ?? ('Section ' . ($idx + 1))));
                $content = trim((string)($sec['content'] ?? ''));
                $quizJson = !empty($sec['quiz']) ? json_encode($sec['quiz']) : null;
                if ($secTitle === '' && $content === '') continue;
                $insSec->execute([$noteId, $modTitle, $secTitle, $content, $quizJson, $idx]);
            }

            $db->commit();
            http_response_code(201);
            self::getNote($noteId);
        } catch (\Throwable $e) {
            $db->rollBack();
            http_response_code(500);
            echo json_encode(['detail' => 'Failed to save study note: ' . $e->getMessage()]);
        }
    }

    public static function updateNote(int $id): void {
        $user = self::getAuthenticatedUser();
        $db = Database::getConnection();
        self::ensureNotesSchema($db);

        if (!self::canManageNote($user, $db, $id)) {
            http_response_code(403);
            echo json_encode(['detail' => 'Permission required to update this study note.']);
            return;
        }

        $input = json_decode(file_get_contents('php://input'), true) ?: $_POST;
        $courseId = !empty($input['course']) ? (int)$input['course'] : (!empty($input['course_id']) ? (int)$input['course_id'] : null);
        $semesterId = !empty($input['semester']) ? (int)$input['semester'] : (!empty($input['semester_id']) ? (int)$input['semester_id'] : null);
        $unitId = !empty($input['unit']) ? (int)$input['unit'] : (!empty($input['unit_id']) ? (int)$input['unit_id'] : null);

        $fields = [];
        $params = [];
        if (isset($input['title'])) { $fields[] = 'title = ?'; $params[] = trim((string)$input['title']); }
        if (isset($input['description'])) { $fields[] = 'description = ?'; $params[] = trim((string)$input['description']); }
        if (array_key_exists('course', $input) || array_key_exists('course_id', $input)) { $fields[] = 'course_id = ?'; $params[] = $courseId; }
        if (array_key_exists('semester', $input) || array_key_exists('semester_id', $input)) { $fields[] = 'semester_id = ?'; $params[] = $semesterId; }
        if (array_key_exists('unit', $input) || array_key_exists('unit_id', $input)) { $fields[] = 'unit_id = ?'; $params[] = $unitId; }
        if (isset($input['is_published'])) { $fields[] = 'is_published = ?'; $params[] = (int)(bool)$input['is_published']; }
        if (isset($input['source_type'])) { $fields[] = 'source_type = ?'; $params[] = trim((string)$input['source_type']); }
        if (array_key_exists('source_pdf_path', $input)) { $fields[] = 'source_pdf_path = ?'; $params[] = $input['source_pdf_path'] ?: null; }

        $db->beginTransaction();
        try {
            if (!empty($fields)) {
                $params[] = $id;
                $db->prepare('UPDATE academic_studynote SET ' . implode(', ', $fields) . ' WHERE id = ?')->execute($params);
            }

            if (isset($input['sections']) && is_array($input['sections'])) {
                $db->prepare('DELETE FROM academic_studynote_section WHERE note_id = ?')->execute([$id]);
                $insSec = $db->prepare('INSERT INTO academic_studynote_section (note_id, module_title, section_title, content, quiz_json, sort_order) VALUES (?, ?, ?, ?, ?, ?)');
                foreach ($input['sections'] as $idx => $sec) {
                    $modTitle = trim((string)($sec['module_title'] ?? 'Module 1')) ?: 'Module 1';
                    $secTitle = trim((string)($sec['section_title'] ?? ('Section ' . ($idx + 1))));
                    $content = trim((string)($sec['content'] ?? ''));
                    $quizJson = !empty($sec['quiz']) ? json_encode($sec['quiz']) : null;
                    if ($secTitle === '' && $content === '') continue;
                    $insSec->execute([$id, $modTitle, $secTitle, $content, $quizJson, $idx]);
                }
            }

            $db->commit();
            self::getNote($id);
        } catch (\Throwable $e) {
            $db->rollBack();
            http_response_code(500);
            echo json_encode(['detail' => 'Failed to update study note: ' . $e->getMessage()]);
        }
    }

    public static function deleteNote(int $id): void {
        $user = self::getAuthenticatedUser();
        $db = Database::getConnection();
        self::ensureNotesSchema($db);

        if (!self::canManageNote($user, $db, $id)) {
            http_response_code(403);
            echo json_encode(['detail' => 'Permission required to delete this study note.']);
            return;
        }

        $db->prepare('DELETE FROM academic_studynote_progress WHERE note_id = ?')->execute([$id]);
        $db->prepare('DELETE FROM academic_studynote_section WHERE note_id = ?')->execute([$id]);
        $db->prepare('DELETE FROM academic_studynote WHERE id = ?')->execute([$id]);
        http_response_code(204);
    }

    public static function toggleSectionProgress(int $noteId): void {
        $user = self::getAuthenticatedUser();
        if (!$user) {
            http_response_code(401);
            echo json_encode(['detail' => 'Authentication credentials were not provided.']);
            return;
        }

        $db = Database::getConnection();
        self::ensureNotesSchema($db);
        $uid = (int)($user['user_id'] ?? $user['id'] ?? 0);

        $input = json_decode(file_get_contents('php://input'), true) ?: $_POST;
        $sectionId = (int)($input['section_id'] ?? 0);
        $completed = array_key_exists('completed', $input) ? (bool)$input['completed'] : true;

        if ($sectionId <= 0) {
            http_response_code(400);
            echo json_encode(['detail' => 'section_id is required.']);
            return;
        }

        if ($completed) {
            $db->prepare('INSERT IGNORE INTO academic_studynote_progress (note_id, section_id, student_id, completed_at) VALUES (?, ?, ?, NOW())')
               ->execute([$noteId, $sectionId, $uid]);
        } else {
            $db->prepare('DELETE FROM academic_studynote_progress WHERE note_id = ? AND section_id = ? AND student_id = ?')
               ->execute([$noteId, $sectionId, $uid]);
        }

        $totalStmt = $db->prepare('SELECT COUNT(*) FROM academic_studynote_section WHERE note_id = ?');
        $totalStmt->execute([$noteId]);
        $total = (int)$totalStmt->fetchColumn();

        $pStmt = $db->prepare('SELECT section_id FROM academic_studynote_progress WHERE note_id = ? AND student_id = ?');
        $pStmt->execute([$noteId, $uid]);
        $completedIds = array_map('intval', $pStmt->fetchAll(PDO::FETCH_COLUMN) ?: []);
        $completedCount = count($completedIds);

        echo json_encode([
            'status' => 'success',
            'completed_section_ids' => $completedIds,
            'total_sections' => $total,
            'completed_sections' => $completedCount,
            'progress_percent' => $total > 0 ? (int)round(($completedCount / $total) * 100) : 0,
        ]);
    }

    public static function getNoteStudentProgress(int $id): void {
        $user = self::getAuthenticatedUser();
        $db = Database::getConnection();
        self::ensureNotesSchema($db);

        if (!self::canManageNote($user, $db, $id)) {
            http_response_code(403);
            echo json_encode(['detail' => 'Permission required to view student progress.']);
            return;
        }

        $noteStmt = $db->prepare('SELECT id, title, course_id, semester_id, unit_id FROM academic_studynote WHERE id = ? LIMIT 1');
        $noteStmt->execute([$id]);
        $note = $noteStmt->fetch();
        if (!$note) {
            http_response_code(404);
            echo json_encode(['detail' => 'Study note not found.']);
            return;
        }

        $totalStmt = $db->prepare('SELECT COUNT(*) FROM academic_studynote_section WHERE note_id = ?');
        $totalStmt->execute([$id]);
        $totalSections = (int)$totalStmt->fetchColumn();

        $courseId = !empty($note['course_id']) ? (int)$note['course_id'] : 0;
        $semesterId = !empty($note['semester_id']) ? (int)$note['semester_id'] : null;
        $unitId = !empty($note['unit_id']) ? (int)$note['unit_id'] : 0;

        $sql = "SELECT DISTINCT u.id, u.first_name, u.last_name, u.username, u.registration_number, u.email,
                       (SELECT COUNT(*) FROM academic_studynote_progress p WHERE p.note_id = ? AND p.student_id = u.id) as completed_sections,
                       (SELECT MAX(p.completed_at) FROM academic_studynote_progress p WHERE p.note_id = ? AND p.student_id = u.id) as last_read_at
                FROM users_user u
                WHERE u.role = 'STUDENT' AND (
                    u.id IN (SELECT student_id FROM academic_studynote_progress WHERE note_id = ?)
                    OR (? > 0 AND u.id IN (SELECT student_id FROM academic_unitregistration WHERE unit_id = ?))
                    OR (? > 0 AND u.id IN (SELECT student_id FROM academic_shortcourse_enrollment WHERE course_id = ?))
                    OR (? > 0 AND u.course_id = ? AND (? IS NULL OR u.semester_id = ?))
                )
                ORDER BY completed_sections DESC, u.first_name ASC";
        $stmt = $db->prepare($sql);
        $stmt->execute([$id, $id, $id, $unitId, $unitId, $courseId, $courseId, $courseId, $courseId, $semesterId, $semesterId ?: 0]);
        $rows = $stmt->fetchAll() ?: [];

        foreach ($rows as &$r) {
            $r['id'] = (int)$r['id'];
            $r['name'] = trim(($r['first_name'] ?? '') . ' ' . ($r['last_name'] ?? '')) ?: ($r['username'] ?? '');
            $comp = (int)($r['completed_sections'] ?? 0);
            $r['completed_sections'] = $comp;
            $r['total_sections'] = $totalSections;
            $r['progress_percent'] = $totalSections > 0 ? (int)round(($comp / $totalSections) * 100) : 0;
        }

        echo json_encode(['note_title' => $note['title'], 'total_sections' => $totalSections, 'students' => $rows]);
    }

    private static function callGeminiForModules(array $parts): array {
        $geminiKey = getenv('GEMINI_API_KEY') ?: '';
        if ($geminiKey === '') {
            throw new \RuntimeException('GEMINI_API_KEY is not configured in backend_php/.env on the server.');
        }

        $url = "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key=" . urlencode($geminiKey);
        $payload = json_encode([
            'contents' => [[
                'role' => 'user',
                'parts' => $parts,
            ]],
            'generationConfig' => [
                'responseMimeType' => 'application/json',
                'temperature' => 0.5,
            ]
        ]);

        $ch = curl_init($url);
        curl_setopt_array($ch, [
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_POST => true,
            CURLOPT_HTTPHEADER => ['Content-Type: application/json'],
            CURLOPT_POSTFIELDS => $payload,
            CURLOPT_TIMEOUT => 90,
        ]);
        $resp = curl_exec($ch);
        $code = curl_getinfo($ch, CURLINFO_HTTP_CODE);
        $curlErr = curl_error($ch);
        curl_close($ch);

        if ($code < 200 || $code >= 300 || !$resp) {
            $decodedErr = json_decode((string)$resp, true);
            $msg = $decodedErr['error']['message'] ?? ($curlErr ?: "HTTP {$code}");
            throw new \RuntimeException("AI service error: {$msg}");
        }

        $decoded = json_decode($resp, true);
        $rawText = $decoded['candidates'][0]['content']['parts'][0]['text'] ?? '';
        $rawText = preg_replace('/^```json\s*|\s*```$/i', '', trim((string)$rawText));
        $data = json_decode($rawText, true);
        if (!is_array($data)) {
            throw new \RuntimeException('AI did not return valid JSON modules.');
        }
        return $data;
    }

    private static function flattenModules(array $data): array {
        $modules = $data['modules'] ?? (isset($data[0]) ? $data : []);
        $sections = [];
        foreach ($modules as $mIdx => $mod) {
            if (!is_array($mod)) continue;
            $modTitle = trim((string)($mod['module_title'] ?? $mod['title'] ?? ('Module ' . ($mIdx + 1))));
            $modSections = $mod['sections'] ?? [];
            if (!is_array($modSections) || empty($modSections)) {
                $sections[] = [
                    'module_title' => $modTitle,
                    'section_title' => $modTitle,
                    'content' => trim((string)($mod['content'] ?? '')),
                ];
                continue;
            }
            foreach ($modSections as $sIdx => $sec) {
                if (!is_array($sec)) continue;
                $quiz = null;
                $rawQuiz = $sec['check_question'] ?? ($sec['quiz'] ?? null);
                if (is_array($rawQuiz) && !empty($rawQuiz['question']) && is_array($rawQuiz['options'] ?? null)) {
                    $quiz = [
                        'question' => trim((string)$rawQuiz['question']),
                        'options' => array_slice(array_values(array_map('strval', $rawQuiz['options'])), 0, 4),
                        'correct_option_index' => isset($rawQuiz['correct_option_index']) ? max(0, min(3, (int)$rawQuiz['correct_option_index'])) : 0,
                    ];
                }
                $sections[] = [
                    'module_title' => $modTitle,
                    'section_title' => trim((string)($sec['section_title'] ?? $sec['title'] ?? ('Section ' . ($sIdx + 1)))),
                    'content' => trim((string)($sec['content'] ?? '')),
                    'quiz' => $quiz,
                ];
            }
        }
        return $sections;
    }

    public static function aiGenerateNotes(): void {
        $user = self::getAuthenticatedUser();
        if (!$user || !in_array($user['role'] ?? '', ['ADMIN', 'MANAGER', 'DIRECTOR', 'INSTRUCTOR'], true)) {
            http_response_code(403);
            echo json_encode(['detail' => 'Instructor or Admin permission required.']);
            return;
        }

        $input = json_decode(file_get_contents('php://input'), true) ?: $_POST;
        $prompt = trim((string)($input['prompt'] ?? ''));
        $numModules = max(1, min(10, (int)($input['num_modules'] ?? 3)));
        $level = trim((string)($input['level'] ?? 'College / Practical'));

        if ($prompt === '') {
            http_response_code(400);
            echo json_encode(['detail' => 'Please enter a topic or prompt for the notes.']);
            return;
        }

        $instruction = "You are an experienced, empathetic college lecturer writing study notes for students ({$level} level). "
            . "Create {$numModules} well-structured learning modules with 2-3 clear sections per module on the topic below.\n"
            . "HUMANIZATION RULES:\n"
            . "- Write in a warm, natural, human teaching voice — like a supportive lecturer explaining concepts face-to-face.\n"
            . "- Avoid robotic AI phrases like 'In conclusion', 'Delve into', 'Tapestry', 'Testament to', or 'It is important to note'.\n"
            . "- Include practical real-world examples, clear bullet points, and a short 'Key Takeaway:' at the end of each section.\n"
            . "- On the LAST section of each module, include a `check_question` object (`{\"question\": string, \"options\": [4 strings], \"correct_option_index\": 0..3}`) as a quick NetAcad-style Knowledge Check (set `check_question: null` on earlier sections).\n"
            . "Return ONLY valid JSON matching:\n"
            . "{\"title\": string, \"description\": string, \"modules\": [{\"module_title\": string, \"sections\": [{\"section_title\": string, \"content\": string, \"check_question\": object|null}]}]}\n\n"
            . "Topic / Prompt: {$prompt}";

        try {
            $data = self::callGeminiForModules([['text' => $instruction]]);
            $sections = self::flattenModules($data);
            echo json_encode([
                'title' => trim((string)($data['title'] ?? $prompt)),
                'description' => trim((string)($data['description'] ?? '')),
                'sections' => $sections,
            ]);
        } catch (\Throwable $e) {
            http_response_code(502);
            echo json_encode(['detail' => $e->getMessage()]);
        }
    }

    public static function uploadPdfNotes(): void {
        $user = self::getAuthenticatedUser();
        if (!$user || !in_array($user['role'] ?? '', ['ADMIN', 'MANAGER', 'DIRECTOR', 'INSTRUCTOR'], true)) {
            http_response_code(403);
            echo json_encode(['detail' => 'Instructor or Admin permission required.']);
            return;
        }

        if (empty($_FILES['pdf_file']) || $_FILES['pdf_file']['error'] !== UPLOAD_ERR_OK) {
            http_response_code(400);
            echo json_encode(['detail' => 'Please upload a valid PDF file.']);
            return;
        }

        $tmpPath = $_FILES['pdf_file']['tmp_name'];
        $origName = basename((string)$_FILES['pdf_file']['name']);
        $ext = strtolower(pathinfo($origName, PATHINFO_EXTENSION));
        if ($ext !== 'pdf') {
            http_response_code(400);
            echo json_encode(['detail' => 'Only PDF files are supported.']);
            return;
        }

        $uploadDir = __DIR__ . '/../../uploads/notes/';
        if (!is_dir($uploadDir)) {
            @mkdir($uploadDir, 0775, true);
        }
        $safeName = 'note_' . time() . '_' . preg_replace('/[^a-zA-Z0-9_.-]/', '_', $origName);
        $destPath = $uploadDir . $safeName;
        if (!move_uploaded_file($tmpPath, $destPath)) {
            http_response_code(500);
            echo json_encode(['detail' => 'Failed to save uploaded PDF.']);
            return;
        }

        $pdfBytes = file_get_contents($destPath);
        if ($pdfBytes === false || strlen($pdfBytes) === 0) {
            http_response_code(400);
            echo json_encode(['detail' => 'Uploaded PDF is empty.']);
            return;
        }

        $numModules = max(1, min(12, (int)($_POST['num_modules'] ?? 4)));
        $instruction = "Read the attached PDF study notes and organize them into {$numModules} clear, student-friendly learning modules with 2-4 sections per module.\n"
            . "HUMANIZATION RULES:\n"
            . "- Rewrite and humanize the explanations so they read naturally like an engaging lecturer speaking to students, while preserving every key fact, definition, and formula from the PDF.\n"
            . "- Use clear headings, bullet points, practical examples, and a brief 'Key Takeaway:' per section.\n"
            . "- On the LAST section of each module, include a `check_question` object (`{\"question\": string, \"options\": [4 strings], \"correct_option_index\": 0..3}`) as a quick NetAcad-style Knowledge Check (set `check_question: null` on earlier sections).\n"
            . "Return ONLY valid JSON matching:\n"
            . "{\"title\": string, \"description\": string, \"modules\": [{\"module_title\": string, \"sections\": [{\"section_title\": string, \"content\": string, \"check_question\": object|null}]}]}";

        try {
            $data = self::callGeminiForModules([
                [
                    'inlineData' => [
                        'mimeType' => 'application/pdf',
                        'data' => base64_encode($pdfBytes),
                    ]
                ],
                ['text' => $instruction],
            ]);
            $sections = self::flattenModules($data);
            echo json_encode([
                'title' => trim((string)($data['title'] ?? pathinfo($origName, PATHINFO_FILENAME))),
                'description' => trim((string)($data['description'] ?? '')),
                'source_pdf_path' => 'notes/' . $safeName,
                'sections' => $sections,
            ]);
        } catch (\Throwable $e) {
            http_response_code(502);
            echo json_encode(['detail' => $e->getMessage()]);
        }
    }
}
