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

    private static function ensureExamSchema(PDO $db): void {
        AcademicController::ensureShortCourseTable($db);
        try {
            $cols = $db->query('SHOW COLUMNS FROM academic_onlineexam')->fetchAll(PDO::FETCH_COLUMN);
            if (!in_array('course_id', $cols, true)) {
                $db->exec('ALTER TABLE academic_onlineexam ADD COLUMN course_id INT NULL');
            }
            if (!in_array('created_by_id', $cols, true)) {
                $db->exec('ALTER TABLE academic_onlineexam ADD COLUMN created_by_id INT NULL');
            }
            if (!in_array('semester_id', $cols, true)) {
                $db->exec('ALTER TABLE academic_onlineexam ADD COLUMN semester_id INT NULL');
            }
            if (!in_array('unit_id', $cols, true)) {
                $db->exec('ALTER TABLE academic_onlineexam ADD COLUMN unit_id INT NULL');
            }
        } catch (\Throwable $e) {}
    }

    private static function canManageExam(?array $user, PDO $db, ?int $examId = null, ?int $courseId = null): bool {
        if (!$user) return false;
        $role = $user['role'] ?? '';
        $uid = (int)($user['user_id'] ?? $user['id'] ?? 0);
        if (in_array($role, ['ADMIN', 'MANAGER', 'DIRECTOR'], true)) return true;
        if ($role !== 'INSTRUCTOR') return false;

        if ($examId !== null) {
            $stmt = $db->prepare('SELECT e.created_by_id, c.instructor_id FROM academic_onlineexam e LEFT JOIN academic_course c ON e.course_id = c.id WHERE e.id = ? LIMIT 1');
            $stmt->execute([$examId]);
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
        return true; // Instructor creating exam for their supervised course
    }

    public static function listOnlineExams(): void {
        $user = self::getAuthenticatedUser();
        $db = Database::getConnection();
        self::ensureExamSchema($db);

        $role = $user['role'] ?? '';
        $uid = (int)($user['user_id'] ?? $user['id'] ?? 0);
        $isAdmin = in_array($role, ['ADMIN', 'MANAGER', 'DIRECTOR'], true);

        if ($isAdmin) {
            $sql = 'SELECT e.*, c.name as course_name, s.name as semester_name, u.name as unit_name, u.code as unit_code,
                    (SELECT COUNT(*) FROM academic_onlineexamattendance a WHERE a.exam_id = e.id) as attendance_count 
                    FROM academic_onlineexam e 
                    LEFT JOIN academic_course c ON e.course_id = c.id
                    LEFT JOIN academic_semester s ON e.semester_id = s.id
                    LEFT JOIN academic_unit u ON e.unit_id = u.id
                    ORDER BY e.id DESC';
            $stmt = $db->query($sql);
        } elseif ($role === 'INSTRUCTOR') {
            $sql = 'SELECT e.*, c.name as course_name, s.name as semester_name, u.name as unit_name, u.code as unit_code,
                    (SELECT COUNT(*) FROM academic_onlineexamattendance a WHERE a.exam_id = e.id) as attendance_count 
                    FROM academic_onlineexam e 
                    LEFT JOIN academic_course c ON e.course_id = c.id
                    LEFT JOIN academic_semester s ON e.semester_id = s.id
                    LEFT JOIN academic_unit u ON e.unit_id = u.id
                    WHERE e.created_by_id = ? OR c.instructor_id = ?
                    ORDER BY e.id DESC';
            $stmt = $db->prepare($sql);
            $stmt->execute([$uid, $uid]);
        } else {
            $sql = 'SELECT e.id, e.title, e.class_name, e.course_id, c.name as course_name, e.semester_id, s.name as semester_name, e.unit_id, u.name as unit_name, u.code as unit_code, e.duration_minutes, e.is_active, e.created_at 
                    FROM academic_onlineexam e
                    LEFT JOIN academic_course c ON e.course_id = c.id
                    LEFT JOIN academic_semester s ON e.semester_id = s.id
                    LEFT JOIN academic_unit u ON e.unit_id = u.id
                    WHERE e.is_active = 1 ORDER BY e.id DESC';
            $stmt = $db->query($sql);
        }

        $rows = $stmt->fetchAll() ?: [];
        foreach ($rows as &$r) {
            $r['id'] = (int)$r['id'];
            $r['course'] = !empty($r['course_id']) ? (int)$r['course_id'] : null;
            $r['semester'] = !empty($r['semester_id']) ? (int)$r['semester_id'] : null;
            $r['unit'] = !empty($r['unit_id']) ? (int)$r['unit_id'] : null;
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
        self::ensureExamSchema($db);
        $uid = (int)($user['user_id'] ?? $user['id'] ?? 0);

        $uStmt = $db->prepare('SELECT u.course_id, u.semester_id, u.registration_number, u.username, u.email, c.name as course_name 
                               FROM users_user u 
                               LEFT JOIN academic_course c ON u.course_id = c.id 
                               WHERE u.id = ? LIMIT 1');
        $uStmt->execute([$uid]);
        $uRow = $uStmt->fetch() ?: [];
        $courseId = !empty($uRow['course_id']) ? (int)$uRow['course_id'] : 0;
        $semesterId = !empty($uRow['semester_id']) ? (int)$uRow['semester_id'] : 0;
        $regNo = trim((string)($uRow['registration_number'] ?? ''));
        $username = trim((string)($uRow['username'] ?? ''));
        $email = trim((string)($uRow['email'] ?? ''));

        $identifiers = array_values(array_unique(array_filter([$regNo, $username, $email], fn($v) => $v !== '')));
        if (empty($identifiers)) {
            $identifiers = ['__none__'];
        }
        $placeholders = implode(',', array_fill(0, count($identifiers), 'LOWER(?)'));

        $sql = "SELECT DISTINCT e.id, e.title, e.class_name, e.course_id, c.name as course_name, e.semester_id, s.name as semester_name, e.unit_id, un.name as unit_name, un.code as unit_code, e.duration_minutes, e.is_active, e.created_at
                FROM academic_onlineexam e
                LEFT JOIN academic_course c ON e.course_id = c.id
                LEFT JOIN academic_semester s ON e.semester_id = s.id
                LEFT JOIN academic_unit un ON e.unit_id = un.id
                WHERE e.is_active = 1
                  AND (
                    (e.unit_id IS NOT NULL AND (
                        e.unit_id IN (SELECT unit_id FROM academic_unitregistration WHERE student_id = ?)
                        OR (e.course_id = ? AND (e.semester_id IS NULL OR e.semester_id = ?))
                    ))
                    OR (e.unit_id IS NULL AND e.semester_id IS NOT NULL AND e.course_id = ? AND e.semester_id = ?)
                    OR (e.unit_id IS NULL AND e.semester_id IS NULL AND e.course_id = ?)
                    OR e.course_id IN (SELECT course_id FROM academic_shortcourse_enrollment WHERE student_id = ?)
                    OR e.id IN (SELECT exam_id FROM academic_onlineexamattendance WHERE LOWER(TRIM(student_reg_no)) IN ({$placeholders}))
                  )
                  AND NOT EXISTS (
                    SELECT 1 FROM academic_onlineexamattendance a
                    WHERE a.exam_id = e.id AND LOWER(TRIM(a.student_reg_no)) IN ({$placeholders}) AND a.has_submitted = 1
                  )
                ORDER BY e.id DESC";
        $params = array_merge([$uid, $courseId, $semesterId, $courseId, $semesterId, $courseId, $uid], $identifiers, $identifiers);
        $stmt = $db->prepare($sql);
        $stmt->execute($params);
        $rows = $stmt->fetchAll() ?: [];
        foreach ($rows as &$r) {
            $r['id'] = (int)$r['id'];
            $r['exam'] = (int)$r['id'];
            $r['exam_title'] = $r['title'];
            $r['exam_class'] = $r['class_name'] ?: ($r['course_name'] ?? 'Online Exam');
            $r['exam_duration'] = (int)($r['duration_minutes'] ?? 60);
            $r['course'] = !empty($r['course_id']) ? (int)$r['course_id'] : null;
            $r['duration_minutes'] = (int)($r['duration_minutes'] ?? 60);
            $r['is_active'] = (bool)($r['is_active'] ?? true);
        }
        echo json_encode($rows);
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

        $missedQuestions = [];

        foreach ($questions as $idx => $q) {
            $studentAnswer = $answers[(string)$idx] ?? $answers[$idx] ?? null;
            $qText = $q['question_text'] ?? ($q['question'] ?? '');
            $isCorrect = false;
            $yourAnswerText = 'Not answered';
            $correctAnswerText = '';

            if (($q['question_type'] ?? 'multiple_choice') === 'text') {
                $expectedRaw = trim((string)($q['correct_answer_text'] ?? ''));
                $givenRaw = trim((string)($studentAnswer ?? ''));
                $correctAnswerText = $expectedRaw;
                $yourAnswerText = $givenRaw !== '' ? $givenRaw : 'Not answered';
                if ($expectedRaw !== '' && strtolower($givenRaw) === strtolower($expectedRaw)) {
                    $isCorrect = true;
                }
            } else {
                $opts = is_array($q['options'] ?? null) ? $q['options'] : [];
                $correctIdx = (int)($q['correct_option_index'] ?? -1);
                $correctAnswerText = $opts[$correctIdx] ?? '';
                if ($studentAnswer !== null && $studentAnswer !== '') {
                    $givenIdx = (int)$studentAnswer;
                    $yourAnswerText = $opts[$givenIdx] ?? 'Not answered';
                    if ($givenIdx === $correctIdx) {
                        $isCorrect = true;
                    }
                }
            }

            if ($isCorrect) {
                $correctCount++;
            } else {
                $missedQuestions[] = [
                    'question_number' => $idx + 1,
                    'question_text' => $qText,
                    'your_answer' => $yourAnswerText,
                    'correct_answer' => $correctAnswerText,
                ];
            }
        }

        $score = $totalQuestions > 0 ? round(($correctCount / $totalQuestions) * 100, 2) : 0;

        $uStmt = $db->prepare('SELECT registration_number, username, email FROM users_user WHERE id = ? LIMIT 1');
        $uStmt->execute([(int)($user['user_id'] ?? $user['id'] ?? 0)]);
        $uRow = $uStmt->fetch() ?: [];
        $regNo = trim((string)($uRow['registration_number'] ?? '')) ?: (trim((string)($uRow['email'] ?? '')) ?: ($user['username'] ?? ''));
        $identifiers = array_values(array_unique(array_filter([
            trim((string)($uRow['registration_number'] ?? '')),
            trim((string)($uRow['username'] ?? '')),
            trim((string)($uRow['email'] ?? '')),
            trim((string)($user['username'] ?? '')),
        ], fn($v) => $v !== '')));

        $existingAtt = null;
        if (!empty($identifiers)) {
            $ph = implode(',', array_fill(0, count($identifiers), 'LOWER(?)'));
            $chk = $db->prepare("SELECT id FROM academic_onlineexamattendance WHERE exam_id = ? AND LOWER(student_reg_no) IN ({$ph}) LIMIT 1");
            $chk->execute(array_merge([$id], $identifiers));
            $existingAtt = $chk->fetch();
        }

        if ($existingAtt) {
            $db->prepare('UPDATE academic_onlineexamattendance SET has_started = 1, has_submitted = 1, submitted_at = NOW(), score = ?, answers = ? WHERE id = ?')
               ->execute([$score, json_encode($answers), $existingAtt['id']]);
        } else {
            $db->prepare('INSERT INTO academic_onlineexamattendance (exam_id, student_reg_no, has_started, started_at, has_submitted, submitted_at, score, answers) VALUES (?, ?, 1, NOW(), 1, NOW(), ?, ?)')
               ->execute([$id, $regNo, $score, json_encode($answers)]);
        }

        echo json_encode([
            'status' => 'success',
            'score' => $score,
            'correct_count' => $correctCount,
            'total_questions' => $totalQuestions,
            'missed_questions' => $missedQuestions
        ]);
    }

    public static function createOnlineExam(): void {
        $user = self::getAuthenticatedUser();
        $db = Database::getConnection();
        self::ensureExamSchema($db);

        $input = json_decode(file_get_contents('php://input'), true) ?: $_POST;
        $courseId = !empty($input['course']) ? (int)$input['course'] : (!empty($input['course_id']) ? (int)$input['course_id'] : null);
        $semesterId = !empty($input['semester']) ? (int)$input['semester'] : (!empty($input['semester_id']) ? (int)$input['semester_id'] : null);
        $unitId = !empty($input['unit']) ? (int)$input['unit'] : (!empty($input['unit_id']) ? (int)$input['unit_id'] : null);

        if (!self::canManageExam($user, $db, null, $courseId)) {
            http_response_code(403);
            echo json_encode(['detail' => 'Permission required to create exams for this course.']);
            return;
        }

        $title = trim($input['title'] ?? '');
        $className = trim($input['class_name'] ?? '');
        $duration = (int)($input['duration_minutes'] ?? 60);
        $isActive = isset($input['is_active']) ? (int)(bool)$input['is_active'] : 1;
        $questions = json_encode($input['questions'] ?? []);
        $uid = (int)($user['user_id'] ?? $user['id'] ?? 0);

        if (!$title) {
            http_response_code(400);
            echo json_encode(['detail' => 'Exam title is required.']);
            return;
        }

        if ($courseId && !$className) {
            $cStmt = $db->prepare('SELECT name FROM academic_course WHERE id = ? LIMIT 1');
            $cStmt->execute([$courseId]);
            $className = (string)($cStmt->fetchColumn() ?: 'Short Course');
        }

        $stmt = $db->prepare('INSERT INTO academic_onlineexam (title, class_name, course_id, semester_id, unit_id, created_by_id, duration_minutes, is_active, questions, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, NOW())');
        $stmt->execute([$title, $className, $courseId, $semesterId, $unitId, $uid, $duration, $isActive, $questions]);
        $newId = (int)$db->lastInsertId();

        http_response_code(201);
        echo json_encode([
            'id' => $newId,
            'title' => $title,
            'class_name' => $className,
            'course' => $courseId,
            'semester' => $semesterId,
            'unit' => $unitId,
            'duration_minutes' => $duration,
            'is_active' => (bool)$isActive,
            'questions' => json_decode($questions, true),
        ]);
    }

    public static function updateOnlineExam(int $id): void {
        $user = self::getAuthenticatedUser();
        $db = Database::getConnection();
        self::ensureExamSchema($db);

        if (!self::canManageExam($user, $db, $id)) {
            http_response_code(403);
            echo json_encode(['detail' => 'Permission required to update this exam.']);
            return;
        }

        $input = json_decode(file_get_contents('php://input'), true) ?: $_POST;

        $fields = [];
        $params = [];
        if (isset($input['title'])) { $fields[] = 'title = ?'; $params[] = trim($input['title']); }
        if (isset($input['class_name'])) { $fields[] = 'class_name = ?'; $params[] = trim($input['class_name']); }
        if (array_key_exists('course', $input) || array_key_exists('course_id', $input)) {
            $cid = !empty($input['course']) ? (int)$input['course'] : (!empty($input['course_id']) ? (int)$input['course_id'] : null);
            $fields[] = 'course_id = ?';
            $params[] = $cid;
        }
        if (array_key_exists('semester', $input) || array_key_exists('semester_id', $input)) {
            $sid = !empty($input['semester']) ? (int)$input['semester'] : (!empty($input['semester_id']) ? (int)$input['semester_id'] : null);
            $fields[] = 'semester_id = ?';
            $params[] = $sid;
        }
        if (array_key_exists('unit', $input) || array_key_exists('unit_id', $input)) {
            $uidVal = !empty($input['unit']) ? (int)$input['unit'] : (!empty($input['unit_id']) ? (int)$input['unit_id'] : null);
            $fields[] = 'unit_id = ?';
            $params[] = $uidVal;
        }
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
        $db = Database::getConnection();
        self::ensureExamSchema($db);

        if (!self::canManageExam($user, $db, $id)) {
            http_response_code(403);
            echo json_encode(['detail' => 'Permission required to delete this exam.']);
            return;
        }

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
        $stmt = $db->prepare('SELECT a.*, u.first_name, u.last_name, u.username, u.email, u.registration_number
                              FROM academic_onlineexamattendance a
                              LEFT JOIN users_user u ON (LOWER(u.registration_number) = LOWER(a.student_reg_no) OR LOWER(u.username) = LOWER(a.student_reg_no) OR LOWER(u.email) = LOWER(a.student_reg_no))
                              WHERE a.exam_id = ? ORDER BY a.id DESC');
        $stmt->execute([$id]);
        $rows = $stmt->fetchAll() ?: [];
        foreach ($rows as &$r) {
            $r['id'] = (int)$r['id'];
            $r['exam'] = (int)$r['exam_id'];
            $r['has_started'] = (bool)$r['has_started'];
            $r['has_submitted'] = (bool)$r['has_submitted'];
            $r['score'] = $r['score'] !== null ? (float)$r['score'] : null;
            $r['answers'] = json_decode($r['answers'] ?? '[]', true) ?: [];
            $r['student_name'] = trim(($r['first_name'] ?? '') . ' ' . ($r['last_name'] ?? '')) ?: ($r['username'] ?? $r['student_reg_no']);
        }
        echo json_encode($rows);
    }

    public static function addAttendance(int $id): void {
        $user = self::getAuthenticatedUser();
        $db = Database::getConnection();
        if (!self::canManageExam($user, $db, $id)) {
            http_response_code(403);
            echo json_encode(['detail' => 'Permission required to manage attendance.']);
            return;
        }

        $input = json_decode(file_get_contents('php://input'), true) ?: $_POST;
        $rawList = $input['registration_numbers'] ?? [];
        if (!empty($input['student_reg_no'])) {
            $rawList[] = $input['student_reg_no'];
        }
        if (!empty($input['email'])) {
            $rawList[] = $input['email'];
        }
        if (!empty($input['identifier'])) {
            $rawList[] = $input['identifier'];
        }

        $regNos = [];
        foreach ($rawList as $item) {
            foreach (preg_split('/[\s,;]+/', trim((string)$item)) as $part) {
                if ($part !== '') $regNos[] = $part;
            }
        }

        $examTitleStmt = $db->prepare('SELECT title FROM academic_onlineexam WHERE id = ? LIMIT 1');
        $examTitleStmt->execute([$id]);
        $examTitle = $examTitleStmt->fetchColumn() ?: 'Online Exam';

        foreach ($regNos as $ident) {
            // Resolve by registration number, email, or username if user exists
            $uStmt = $db->prepare('SELECT id, registration_number, email, username FROM users_user WHERE LOWER(registration_number) = LOWER(?) OR LOWER(email) = LOWER(?) OR LOWER(username) = LOWER(?) LIMIT 1');
            $uStmt->execute([$ident, $ident, $ident]);
            $uRow = $uStmt->fetch();

            $storeVal = $ident;
            $checkVals = [$ident];
            if ($uRow) {
                $storeVal = trim((string)($uRow['registration_number'] ?? '')) ?: (trim((string)($uRow['email'] ?? '')) ?: trim((string)($uRow['username'] ?? $ident)));
                $checkVals = array_values(array_unique(array_filter([
                    $ident,
                    trim((string)($uRow['registration_number'] ?? '')),
                    trim((string)($uRow['email'] ?? '')),
                    trim((string)($uRow['username'] ?? '')),
                ], fn($v) => $v !== '')));
            }

            $ph = implode(',', array_fill(0, count($checkVals), 'LOWER(?)'));
            $chk = $db->prepare("SELECT id FROM academic_onlineexamattendance WHERE exam_id = ? AND LOWER(TRIM(student_reg_no)) IN ({$ph}) LIMIT 1");
            $chk->execute(array_merge([$id], $checkVals));
            if (!$chk->fetch()) {
                $db->prepare('INSERT INTO academic_onlineexamattendance (exam_id, student_reg_no, has_started, has_submitted, answers) VALUES (?, ?, 0, 0, "[]")')
                   ->execute([$id, $storeVal]);

                if ($uRow && !empty($uRow['id'])) {
                    try {
                        $db->prepare('INSERT INTO notifications_notification (user_id, title, message, notification_type, is_read, target_url, action_text, created_at) VALUES (?, ?, ?, ?, 0, ?, ?, NOW())')
                           ->execute([
                               (int)$uRow['id'],
                               'New Online Exam Assigned',
                               "You have been assigned to take the online exam: {$examTitle}.",
                               'INFO',
                               '/dashboard',
                               'Start Exam Now',
                           ]);
                    } catch (\Throwable $e) {}
                }
            }
        }

        echo json_encode(['status' => 'success']);
    }

    public static function removeAttendance(int $id): void {
        $user = self::getAuthenticatedUser();
        $db = Database::getConnection();
        if (!self::canManageExam($user, $db, $id)) {
            http_response_code(403);
            echo json_encode(['detail' => 'Permission required to manage attendance.']);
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
        $examStmt = $db->prepare('SELECT id, title, class_name, duration_minutes, is_active, questions FROM academic_onlineexam WHERE id = ? LIMIT 1');
        $examStmt->execute([$id]);
        $exam = $examStmt->fetch();
        if (!$exam || empty($exam['is_active'])) {
            http_response_code(404);
            echo json_encode(['error' => 'Online exam not found or is currently inactive.']);
            return;
        }

        $uStmt = $db->prepare('SELECT registration_number, username, email FROM users_user WHERE id = ? LIMIT 1');
        $uStmt->execute([(int)($user['user_id'] ?? $user['id'] ?? 0)]);
        $uRow = $uStmt->fetch() ?: [];
        $regNo = trim((string)($uRow['registration_number'] ?? '')) ?: (trim((string)($uRow['email'] ?? '')) ?: ($uRow['username'] ?? ($user['username'] ?? '')));
        $identifiers = array_values(array_unique(array_filter([
            trim((string)($uRow['registration_number'] ?? '')),
            trim((string)($uRow['username'] ?? '')),
            trim((string)($uRow['email'] ?? '')),
            trim((string)($user['username'] ?? '')),
        ], fn($v) => $v !== '')));

        $att = null;
        if (!empty($identifiers)) {
            $ph = implode(',', array_fill(0, count($identifiers), 'LOWER(?)'));
            $chk = $db->prepare("SELECT id, has_started, started_at, has_submitted FROM academic_onlineexamattendance WHERE exam_id = ? AND LOWER(TRIM(student_reg_no)) IN ({$ph}) LIMIT 1");
            $chk->execute(array_merge([$id], $identifiers));
            $att = $chk->fetch();
        }

        if ($att && !empty($att['has_submitted'])) {
            http_response_code(400);
            echo json_encode(['error' => 'You have already submitted this exam.']);
            return;
        }

        $startedAtRaw = null;
        if ($att) {
            if (!$att['has_started'] || empty($att['started_at'])) {
                $db->prepare('UPDATE academic_onlineexamattendance SET has_started = 1, started_at = NOW() WHERE id = ?')->execute([$att['id']]);
                $startedAtRaw = date('c');
            } else {
                $ts = strtotime((string)$att['started_at']);
                $startedAtRaw = $ts ? date('c', $ts) : date('c');
            }
        } else {
            $db->prepare('INSERT INTO academic_onlineexamattendance (exam_id, student_reg_no, has_started, started_at, has_submitted, answers) VALUES (?, ?, 1, NOW(), 0, "[]")')
               ->execute([$id, $regNo]);
            $startedAtRaw = date('c');
        }

        $rawQuestions = json_decode($exam['questions'] ?? '[]', true) ?: [];
        $safeQuestions = [];
        foreach ($rawQuestions as $q) {
            $safeQuestions[] = [
                'question_text' => $q['question_text'] ?? ($q['question'] ?? ''),
                'question_type' => $q['question_type'] ?? 'multiple_choice',
                'options' => is_array($q['options'] ?? null) ? $q['options'] : [],
            ];
        }

        echo json_encode([
            'status' => 'started',
            'exam_id' => (int)$exam['id'],
            'title' => $exam['title'],
            'class_name' => $exam['class_name'],
            'duration_minutes' => (int)($exam['duration_minutes'] ?? 60),
            'started_at' => $startedAtRaw,
            'questions' => $safeQuestions,
        ]);
    }

    public static function aiGenerateQuestions(): void {
        $user = self::getAuthenticatedUser();
        if (!$user || !in_array($user['role'] ?? '', ['ADMIN', 'MANAGER', 'DIRECTOR', 'INSTRUCTOR'], true)) {
            http_response_code(403);
            echo json_encode(['detail' => 'Instructor or Admin permission required.']);
            return;
        }

        $input = json_decode(file_get_contents('php://input'), true) ?: $_POST;
        $prompt = trim($input['prompt'] ?? '');
        $count = max(1, min(30, (int)($input['num_questions'] ?? 5)));
        $difficulty = trim($input['difficulty'] ?? 'Intermediate');

        if (!$prompt) {
            http_response_code(400);
            echo json_encode(['detail' => 'Please enter a prompt describing the questions you want.']);
            return;
        }

        $geminiKey = getenv('GEMINI_API_KEY') ?: '';
        $openaiKey = getenv('OPENAI_API_KEY') ?: '';

        $systemPrompt = "You are an academic exam author. Generate exactly {$count} {$difficulty}-level multiple-choice questions based on the user prompt. "
            . "Return ONLY a valid JSON array (no markdown fences) where each item has: "
            . "{\"question\": string, \"options\": [string, string, string, string], \"correct_option_index\": integer (0 to 3)}.";

        $rawText = null;
        $apiError = null;
        if ($geminiKey !== '') {
            $url = "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key=" . urlencode($geminiKey);
            $payload = json_encode([
                'contents' => [[
                    'role' => 'user',
                    'parts' => [['text' => $systemPrompt . "\n\nTopic/Prompt: " . $prompt]]
                ]],
                'generationConfig' => [
                    'responseMimeType' => 'application/json',
                    'temperature' => 0.4,
                ]
            ]);
            $ch = curl_init($url);
            curl_setopt_array($ch, [
                CURLOPT_RETURNTRANSFER => true,
                CURLOPT_POST => true,
                CURLOPT_HTTPHEADER => ['Content-Type: application/json'],
                CURLOPT_POSTFIELDS => $payload,
                CURLOPT_TIMEOUT => 45,
            ]);
            $resp = curl_exec($ch);
            $code = curl_getinfo($ch, CURLINFO_HTTP_CODE);
            $curlErr = curl_error($ch);
            curl_close($ch);
            if ($code >= 200 && $code < 300 && $resp) {
                $decoded = json_decode($resp, true);
                $rawText = $decoded['candidates'][0]['content']['parts'][0]['text'] ?? null;
            } else {
                $decodedErr = json_decode((string)$resp, true);
                $apiError = $decodedErr['error']['message'] ?? ($curlErr ?: "HTTP {$code}");
            }
        } elseif ($openaiKey !== '') {
            $payload = json_encode([
                'model' => 'gpt-4o-mini',
                'messages' => [
                    ['role' => 'system', 'content' => $systemPrompt],
                    ['role' => 'user', 'content' => $prompt],
                ],
                'temperature' => 0.4,
            ]);
            $ch = curl_init('https://api.openai.com/v1/chat/completions');
            curl_setopt_array($ch, [
                CURLOPT_RETURNTRANSFER => true,
                CURLOPT_POST => true,
                CURLOPT_HTTPHEADER => [
                    'Content-Type: application/json',
                    'Authorization: Bearer ' . $openaiKey,
                ],
                CURLOPT_POSTFIELDS => $payload,
                CURLOPT_TIMEOUT => 45,
            ]);
            $resp = curl_exec($ch);
            $code = curl_getinfo($ch, CURLINFO_HTTP_CODE);
            curl_close($ch);
            if ($code >= 200 && $code < 300 && $resp) {
                $decoded = json_decode($resp, true);
                $rawText = $decoded['choices'][0]['message']['content'] ?? null;
            }
        } else {
            http_response_code(400);
            echo json_encode(['detail' => 'AI API key (GEMINI_API_KEY) is not configured in backend_php/.env on the server.']);
            return;
        }

        if (!$rawText) {
            http_response_code(502);
            $msg = 'AI service did not return valid questions.';
            if ($apiError) $msg .= ' (' . $apiError . ')';
            echo json_encode(['detail' => $msg]);
            return;
        }

        $rawText = preg_replace('/^```json\s*|\s*```$/i', '', trim($rawText));
        $questions = json_decode($rawText, true);
        if (!is_array($questions)) {
            http_response_code(502);
            echo json_encode(['detail' => 'Failed to parse AI-generated questions.']);
            return;
        }

        $normalized = [];
        foreach ($questions as $q) {
            if (empty($q['question']) || empty($q['options']) || !is_array($q['options'])) continue;
            $opts = array_slice(array_values(array_map('strval', $q['options'])), 0, 4);
            while (count($opts) < 4) $opts[] = 'Option ' . (count($opts) + 1);
            $idx = isset($q['correct_option_index']) ? max(0, min(3, (int)$q['correct_option_index'])) : 0;
            $normalized[] = [
                'question' => trim((string)$q['question']),
                'options' => $opts,
                'correct_option_index' => $idx,
            ];
        }

        echo json_encode(['questions' => $normalized]);
    }
}
