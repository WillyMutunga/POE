<?php
namespace App\Controllers;

use App\Utils\Database;
use App\Auth\DjangoPasswordHasher;
use App\Auth\JwtService;
use PDO;

class AuthController {
    public static function login(): void {
        try {
            $input = json_decode(file_get_contents('php://input'), true);
            $username = trim($input['username'] ?? '');
            $password = $input['password'] ?? '';

            if (!$username || !$password) {
                http_response_code(400);
                echo json_encode(['detail' => 'Username and password are required.']);
                return;
            }

            $db = Database::getConnection();
            // Support login by username, registration_number, or email (case-insensitive)
            $stmt = $db->prepare('SELECT * FROM users_user WHERE LOWER(username) = LOWER(:u1) OR LOWER(registration_number) = LOWER(:u2) OR LOWER(email) = LOWER(:u3) LIMIT 1');
            $stmt->execute([':u1' => $username, ':u2' => $username, ':u3' => $username]);
            $user = $stmt->fetch();

            if (!$user) {
                http_response_code(401);
                echo json_encode(['detail' => 'No active account found with the given credentials']);
                return;
            }

            if (!$user['is_active']) {
                http_response_code(401);
                echo json_encode(['detail' => 'User account is disabled.']);
                return;
            }

            if (!DjangoPasswordHasher::checkPassword($password, $user['password'])) {
                http_response_code(401);
                echo json_encode(['detail' => 'No active account found with the given credentials']);
                return;
            }

            $tokens = JwtService::createTokens($user);

            // Fetch course if assigned
            $courseData = null;
            if (!empty($user['course_id'])) {
                $cStmt = $db->prepare('SELECT id, name, level, school_id FROM academic_course WHERE id = ?');
                $cStmt->execute([$user['course_id']]);
                $courseData = $cStmt->fetch() ?: null;
            }

            // Fetch semester if assigned
            $semesterData = null;
            if (!empty($user['semester_id'])) {
                $sStmt = $db->prepare('SELECT id, name FROM academic_semester WHERE id = ?');
                $sStmt->execute([$user['semester_id']]);
                $semesterData = $sStmt->fetch() ?: null;
            }

            // Return exact JSON schema that AuthContext.jsx expects
            echo json_encode([
                'access' => $tokens['access'],
                'refresh' => $tokens['refresh'],
                'user' => [
                    'id' => (int)$user['id'],
                    'username' => $user['username'],
                    'email' => $user['email'],
                    'first_name' => $user['first_name'],
                    'last_name' => $user['last_name'],
                    'role' => $user['role'],
                    'registration_number' => $user['registration_number'],
                    'cdacc_registration_number' => $user['cdacc_registration_number'],
                    'phone_number' => $user['phone_number'],
                    'course' => $user['course_id'] ? (int)$user['course_id'] : null,
                    'course_name' => $courseData['name'] ?? null,
                    'course_display' => $courseData['name'] ?? null,
                    'course_level_display' => $courseData['level'] ?? null,
                    'course_data' => $courseData,
                    'semester' => $user['semester_id'] ? (int)$user['semester_id'] : null,
                    'semester_name' => $semesterData['name'] ?? null,
                    'semester_display' => $semesterData['name'] ?? null,
                    'intake' => $user['intake'],
                    'is_staff' => (bool)$user['is_staff'],
                    'is_superuser' => (bool)$user['is_superuser'],
                ]
            ]);
        } catch (\Throwable $e) {
            http_response_code(500);
            echo json_encode(['detail' => 'Login error: ' . $e->getMessage()]);
        }
    }

    public static function profile(): void {
        try {
            $authHeader = $_SERVER['HTTP_AUTHORIZATION'] ?? '';
            if (!preg_match('/Bearer\s(\S+)/', $authHeader, $matches)) {
                http_response_code(401);
                echo json_encode(['detail' => 'Authentication credentials were not provided.']);
                return;
            }

            $payload = JwtService::decode($matches[1]);
            if (!$payload) {
                http_response_code(401);
                echo json_encode(['detail' => 'Given token not valid for any token type']);
                return;
            }

            $db = Database::getConnection();
            $stmt = $db->prepare('SELECT * FROM users_user WHERE id = ?');
            $stmt->execute([$payload['user_id']]);
            $user = $stmt->fetch();

            if (!$user) {
                http_response_code(404);
                echo json_encode(['detail' => 'User not found.']);
                return;
            }

            $courseData = null;
            if (!empty($user['course_id'])) {
                $cStmt = $db->prepare('SELECT id, name, level, school_id FROM academic_course WHERE id = ?');
                $cStmt->execute([$user['course_id']]);
                $courseData = $cStmt->fetch() ?: null;
            }

            $semesterData = null;
            if (!empty($user['semester_id'])) {
                $sStmt = $db->prepare('SELECT id, name FROM academic_semester WHERE id = ?');
                $sStmt->execute([$user['semester_id']]);
                $semesterData = $sStmt->fetch() ?: null;
            }

            echo json_encode([
                'id' => (int)$user['id'],
                'username' => $user['username'],
                'email' => $user['email'],
                'first_name' => $user['first_name'],
                'last_name' => $user['last_name'],
                'role' => $user['role'],
                'registration_number' => $user['registration_number'],
                'cdacc_registration_number' => $user['cdacc_registration_number'],
                'phone_number' => $user['phone_number'],
                'course' => $user['course_id'] ? (int)$user['course_id'] : null,
                'course_name' => $courseData['name'] ?? null,
                'course_display' => $courseData['name'] ?? null,
                'course_level_display' => $courseData['level'] ?? null,
                'course_data' => $courseData,
                'semester' => $user['semester_id'] ? (int)$user['semester_id'] : null,
                'semester_name' => $semesterData['name'] ?? null,
                'semester_display' => $semesterData['name'] ?? null,
                'intake' => $user['intake']
            ]);
        } catch (\Throwable $e) {
            http_response_code(500);
            echo json_encode(['detail' => 'Profile error: ' . $e->getMessage()]);
        }
    }

    public static function refreshToken(): void {
        $input = json_decode(file_get_contents('php://input'), true);
        $refresh = $input['refresh'] ?? '';

        $payload = JwtService::decode($refresh);
        if (!$payload || ($payload['token_type'] ?? '') !== 'refresh') {
            http_response_code(401);
            echo json_encode(['detail' => 'Token is invalid or expired']);
            return;
        }

        $db = Database::getConnection();
        $stmt = $db->prepare('SELECT * FROM users_user WHERE id = ?');
        $stmt->execute([$payload['user_id']]);
        $user = $stmt->fetch();

        if (!$user || !$user['is_active']) {
            http_response_code(401);
            echo json_encode(['detail' => 'User not found or inactive.']);
            return;
        }

        $tokens = JwtService::createTokens($user);
        echo json_encode(['access' => $tokens['access']]);
    }

    public static function listAll(): void {
        try {
            $authHeader = $_SERVER['HTTP_AUTHORIZATION'] ?? '';
            if (!preg_match('/Bearer\s(\S+)/', $authHeader, $matches)) {
                http_response_code(401);
                echo json_encode(['detail' => 'Authentication credentials were not provided.']);
                return;
            }

            $payload = JwtService::decode($matches[1]);
            if (!$payload) {
                http_response_code(401);
                echo json_encode(['detail' => 'Given token not valid for any token type']);
                return;
            }

            $db = Database::getConnection();
            $sql = 'SELECT u.*, 
                           c.name as course_name, c.level as course_level, c.school_id, 
                           s.name as semester_name, 
                           sch.name as school_name 
                    FROM users_user u 
                    LEFT JOIN academic_course c ON u.course_id = c.id 
                    LEFT JOIN academic_school sch ON c.school_id = sch.id 
                    LEFT JOIN academic_semester s ON u.semester_id = s.id 
                    ORDER BY u.first_name, u.last_name, u.username';
            $users = $db->query($sql)->fetchAll() ?: [];

            // Pre-fetch assigned units for instructors
            $assignedUnitsByUser = [];
            try {
                $auRows = $db->query('SELECT user_id, unit_id FROM academic_unit_instructors')->fetchAll() ?: [];
                foreach ($auRows as $row) {
                    $assignedUnitsByUser[(int)$row['user_id']][] = (int)$row['unit_id'];
                }
            } catch (\Throwable $e) {}

            // Pre-fetch registered units for students
            $registeredUnitsByStudent = [];
            try {
                $regRows = $db->query('SELECT r.student_id, r.unit_id, r.status, un.code, un.name, s.name as semester_name
                                       FROM academic_unitregistration r
                                       INNER JOIN academic_unit un ON r.unit_id = un.id
                                       LEFT JOIN academic_semester s ON un.semester_id = s.id
                                       ORDER BY un.code ASC')->fetchAll() ?: [];
                foreach ($regRows as $rr) {
                    $registeredUnitsByStudent[(int)$rr['student_id']][] = [
                        'unit_id' => (int)$rr['unit_id'],
                        'code' => $rr['code'],
                        'name' => $rr['name'],
                        'semester_name' => $rr['semester_name'],
                        'status' => $rr['status'],
                    ];
                }
            } catch (\Throwable $e) {}

            $results = [];
            foreach ($users as $u) {
                $results[] = [
                    'id' => (int)$u['id'],
                    'registration_number' => $u['registration_number'],
                    'cdacc_registration_number' => $u['cdacc_registration_number'] ?? null,
                    'username' => $u['username'],
                    'email' => $u['email'],
                    'role' => $u['role'],
                    'first_name' => $u['first_name'],
                    'last_name' => $u['last_name'],
                    'full_name' => trim(($u['first_name'] ?? '') . ' ' . ($u['last_name'] ?? '')) ?: $u['username'],
                    'phone_number' => $u['phone_number'] ?? null,
                    'course' => $u['course_id'] ? (int)$u['course_id'] : null,
                    'course_id' => $u['course_id'] ? (int)$u['course_id'] : null,
                    'school' => $u['school_id'] ? (int)$u['school_id'] : null,
                    'school_id' => $u['school_id'] ? (int)$u['school_id'] : null,
                    'school_name' => $u['school_name'] ?? null,
                    'semester' => $u['semester_id'] ? (int)$u['semester_id'] : null,
                    'semester_id' => $u['semester_id'] ? (int)$u['semester_id'] : null,
                    'intake' => $u['intake'],
                    'course_display' => $u['course_name'] ?? null,
                    'semester_display' => $u['semester_name'] ?? null,
                    'course_name' => $u['course_name'] ?? null,
                    'course_level' => $u['course_level'] ?? null,
                    'assigned_units' => $assignedUnitsByUser[(int)$u['id']] ?? [],
                    'registered_units' => $registeredUnitsByStudent[(int)$u['id']] ?? [],
                    'assigned_courses' => $u['course_id'] ? [(int)$u['course_id']] : [],
                    'is_active' => (bool)$u['is_active'],
                    'is_staff' => (bool)$u['is_staff'],
                    'is_superuser' => (bool)$u['is_superuser'],
                ];
            }

            echo json_encode($results);
        } catch (\Throwable $e) {
            http_response_code(500);
            echo json_encode(['detail' => 'Error listing users: ' . $e->getMessage()]);
        }
    }

    public static function myStudents(): void {
        try {
            $authHeader = $_SERVER['HTTP_AUTHORIZATION'] ?? '';
            if (!preg_match('/Bearer\s(\S+)/', $authHeader, $matches)) {
                http_response_code(401);
                echo json_encode(['detail' => 'Authentication credentials were not provided.']);
                return;
            }

            $payload = JwtService::decode($matches[1]);
            if (!$payload) {
                http_response_code(401);
                echo json_encode(['detail' => 'Given token not valid for any token type']);
                return;
            }

            $db = Database::getConnection();
            $uid = (int)($payload['user_id'] ?? 0);
            $uStmt = $db->prepare('SELECT * FROM users_user WHERE id = ?');
            $uStmt->execute([$uid]);
            $currentUser = $uStmt->fetch();
            $courseId = $currentUser['course_id'] ?? null;
            $role = $currentUser['role'] ?? 'INSTRUCTOR';

            $sql = "SELECT u.*, c.name as course_name, s.name as semester_name 
                    FROM users_user u 
                    LEFT JOIN academic_course c ON u.course_id = c.id 
                    LEFT JOIN academic_semester s ON u.semester_id = s.id 
                    WHERE u.role = 'STUDENT'";
            $params = [];

            if ($role === 'INSTRUCTOR') {
                $sql .= " AND (
                    u.course_id IN (
                        SELECT id FROM academic_course WHERE instructor_id = ?
                        UNION SELECT course_id FROM users_user WHERE id = ? AND course_id IS NOT NULL
                    )
                    OR u.id IN (
                        SELECT DISTINCT r.student_id FROM academic_unitregistration r 
                        WHERE r.unit_id IN (
                            SELECT unit_id FROM academic_unit_instructors WHERE user_id = ?
                            UNION SELECT id FROM academic_unit WHERE course_id IN (
                                SELECT id FROM academic_course WHERE instructor_id = ?
                                UNION SELECT course_id FROM users_user WHERE id = ? AND course_id IS NOT NULL
                            )
                        )
                    )
                )";
                $params = [$uid, $uid, $uid, $uid, $uid];
            }

            $sql .= " ORDER BY u.first_name, u.last_name, u.username";
            $stmt = $db->prepare($sql);
            $stmt->execute($params);
            $rows = $stmt->fetchAll();

            $results = [];
            foreach ($rows as $u) {
                $results[] = [
                    'id' => (int)$u['id'],
                    'registration_number' => $u['registration_number'],
                    'cdacc_registration_number' => $u['cdacc_registration_number'] ?? null,
                    'username' => $u['username'],
                    'email' => $u['email'],
                    'role' => $u['role'],
                    'first_name' => $u['first_name'],
                    'last_name' => $u['last_name'],
                    'full_name' => trim(($u['first_name'] ?? '') . ' ' . ($u['last_name'] ?? '')) ?: $u['username'],
                    'phone_number' => $u['phone_number'] ?? null,
                    'course' => $u['course_id'] ? (int)$u['course_id'] : null,
                    'semester' => $u['semester_id'] ? (int)$u['semester_id'] : null,
                    'intake' => $u['intake'],
                    'course_display' => $u['course_name'] ?? 'Unassigned',
                    'semester_display' => $u['semester_name'] ?? 'Unassigned',
                    'course_name' => $u['course_name'] ?? null,
                    'is_active' => (bool)$u['is_active'],
                ];
            }

            echo json_encode($results);
        } catch (\Throwable $e) {
            http_response_code(500);
            echo json_encode(['detail' => 'Error fetching students: ' . $e->getMessage()]);
        }
    }

    public static function updateProfile(): void {
        try {
            $authHeader = $_SERVER['HTTP_AUTHORIZATION'] ?? '';
            if (!preg_match('/Bearer\s(\S+)/', $authHeader, $matches)) {
                http_response_code(401);
                echo json_encode(['detail' => 'Authentication credentials were not provided.']);
                return;
            }
            $payload = JwtService::decode($matches[1]);
            if (!$payload) {
                http_response_code(401);
                echo json_encode(['detail' => 'Invalid token.']);
                return;
            }

            $db = Database::getConnection();
            $uid = (int)($payload['user_id'] ?? 0);
            $input = json_decode(file_get_contents('php://input'), true) ?: $_POST;

            $fields = [];
            $params = [];
            if (isset($input['first_name'])) { $fields[] = 'first_name = ?'; $params[] = trim($input['first_name']); }
            if (isset($input['last_name'])) { $fields[] = 'last_name = ?'; $params[] = trim($input['last_name']); }
            if (isset($input['phone_number'])) { $fields[] = 'phone_number = ?'; $params[] = trim($input['phone_number']); }
            if (isset($input['email'])) { $fields[] = 'email = ?'; $params[] = trim($input['email']); }
            if (!empty($input['password'])) {
                $fields[] = 'password = ?';
                $params[] = \App\Auth\DjangoPasswordHasher::make($input['password']);
            }

            if (!empty($fields)) {
                $params[] = $uid;
                $sql = 'UPDATE users_user SET ' . implode(', ', $fields) . ' WHERE id = ?';
                $stmt = $db->prepare($sql);
                $stmt->execute($params);
            }

            self::profile();
        } catch (\Throwable $e) {
            http_response_code(500);
            echo json_encode(['detail' => 'Error updating profile: ' . $e->getMessage()]);
        }
    }

    public static function exportStudentsPdf(): void {
        try {
            $authHeader = $_SERVER['HTTP_AUTHORIZATION'] ?? '';
            if (!preg_match('/Bearer\s(\S+)/', $authHeader, $matches)) {
                $token = $_GET['token'] ?? '';
                if ($token) {
                    $payload = JwtService::decode($token);
                }
            } else {
                $payload = JwtService::decode($matches[1]);
            }

            $db = Database::getConnection();
            $stmt = $db->query("SELECT u.registration_number, u.username, u.first_name, u.last_name, c.name as course_name 
                                FROM users_user u 
                                LEFT JOIN academic_course c ON u.course_id = c.id 
                                WHERE u.role = 'STUDENT' 
                                ORDER BY u.registration_number ASC");
            $rows = [];
            while ($r = $stmt->fetch()) {
                $name = trim(($r['first_name'] ?? '') . ' ' . ($r['last_name'] ?? '')) ?: $r['username'];
                $rows[] = [$r['registration_number'] ?: '-', $name, $r['course_name'] ?: 'General'];
            }

            $pdfBytes = \App\Utils\Pdf::table('Student Enrolment Register', 'Headway College PoE System', ['Reg Number', 'Full Name', 'Programme'], $rows);
            \App\Http\App::sendFile($pdfBytes, 'student_register.pdf', 'application/pdf');
        } catch (\Throwable $e) {
            http_response_code(500);
            echo json_encode(['detail' => 'Error exporting PDF: ' . $e->getMessage()]);
        }
    }

    public static function createUser(): void {
        try {
            $input = json_decode(file_get_contents('php://input'), true) ?: $_POST;
            $username = trim($input['username'] ?? '');
            $regNo = trim($input['registration_number'] ?? '');
            $cdaccRegNo = trim($input['cdacc_registration_number'] ?? '') ?: null;
            $role = $input['role'] ?? 'STUDENT';
            $courseId = !empty($input['course']) ? (int)$input['course'] : (!empty($input['course_id']) ? (int)$input['course_id'] : null);
            $semesterId = !empty($input['semester']) ? (int)$input['semester'] : (!empty($input['semester_id']) ? (int)$input['semester_id'] : null);
            $intake = trim($input['intake'] ?? 'JANUARY') ?: 'JANUARY';
            $firstName = trim($input['first_name'] ?? '');
            $lastName = trim($input['last_name'] ?? '');

            if (!$username && !$regNo) {
                http_response_code(400);
                echo json_encode(['detail' => 'Username or registration number is required.']);
                return;
            }

            if (!$username) $username = $regNo;
            if (!$regNo) $regNo = $username;
            $email = trim($input['email'] ?? '') ?: "{$username}@headwaycollege.ac.ke";
            $password = !empty($input['password']) ? $input['password'] : ($regNo ?: $username);

            $db = Database::getConnection();
            $hash = \App\Auth\DjangoPasswordHasher::make($password);

            $stmt = $db->prepare('INSERT INTO users_user (username, registration_number, cdacc_registration_number, email, password, role, course_id, semester_id, intake, first_name, last_name, is_active, is_staff, is_superuser, date_joined) 
                                  VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 0, 0, NOW())');
            $stmt->execute([$username, $regNo, $cdaccRegNo, $email, $hash, $role, $courseId, $semesterId, $intake, $firstName, $lastName]);
            $newId = (int)$db->lastInsertId();

            http_response_code(201);
            echo json_encode(['id' => $newId, 'username' => $username, 'registration_number' => $regNo, 'role' => $role]);
        } catch (\Throwable $e) {
            http_response_code(500);
            echo json_encode(['detail' => 'Error creating user: ' . $e->getMessage()]);
        }
    }

    public static function updateUser(int $id): void {
        try {
            $authHeader = $_SERVER['HTTP_AUTHORIZATION'] ?? '';
            if (!preg_match('/Bearer\s(\S+)/', $authHeader, $matches) || !($payload = JwtService::decode($matches[1]))) {
                http_response_code(401);
                echo json_encode(['detail' => 'Authentication credentials were not provided.']);
                return;
            }
            if (!in_array($payload['role'] ?? '', ['ADMIN', 'MANAGER', 'DIRECTOR'], true)) {
                http_response_code(403);
                echo json_encode(['detail' => 'Admin permission required.']);
                return;
            }

            $input = json_decode(file_get_contents('php://input'), true) ?: $_POST;
            $db = Database::getConnection();

            $existingStmt = $db->prepare('SELECT username, registration_number, email FROM users_user WHERE id = ? LIMIT 1');
            $existingStmt->execute([$id]);
            $existingUser = $existingStmt->fetch() ?: [];
            $oldRegNo = trim((string)($existingUser['registration_number'] ?? ''));
            $oldUsername = trim((string)($existingUser['username'] ?? ''));
            $oldEmail = trim((string)($existingUser['email'] ?? ''));

            try {
                $db->exec("UPDATE users_user SET cdacc_registration_number = NULL WHERE cdacc_registration_number = ''");
            } catch (\Throwable $e) {}

            $fields = [];
            $params = [];
            $newRegNo = null;
            if (array_key_exists('registration_number', $input)) {
                $regTrim = trim((string)($input['registration_number'] ?? ''));
                $fields[] = 'registration_number = ?';
                $params[] = $regTrim !== '' ? $regTrim : null;
                if ($regTrim !== '') {
                    $newRegNo = $regTrim;
                }
            }
            if (isset($input['username']) && trim((string)$input['username']) !== '') {
                $fields[] = 'username = ?';
                $params[] = trim((string)$input['username']);
            } elseif ($newRegNo !== null && ($oldUsername === $oldRegNo || $oldUsername === '')) {
                $fields[] = 'username = ?';
                $params[] = $newRegNo;
            }
            if (array_key_exists('cdacc_registration_number', $input)) {
                $cdaccTrim = trim((string)($input['cdacc_registration_number'] ?? ''));
                $fields[] = 'cdacc_registration_number = ?';
                $params[] = $cdaccTrim !== '' ? $cdaccTrim : null;
            }
            if (isset($input['role'])) { $fields[] = 'role = ?'; $params[] = trim($input['role']); }
            if (array_key_exists('course', $input)) { $fields[] = 'course_id = ?'; $params[] = !empty($input['course']) ? (int)$input['course'] : null; }
            if (array_key_exists('semester', $input)) { $fields[] = 'semester_id = ?'; $params[] = !empty($input['semester']) ? (int)$input['semester'] : null; }
            if (isset($input['intake'])) { $fields[] = 'intake = ?'; $params[] = trim($input['intake']); }
            if (isset($input['first_name'])) { $fields[] = 'first_name = ?'; $params[] = trim($input['first_name']); }
            if (isset($input['last_name'])) { $fields[] = 'last_name = ?'; $params[] = trim($input['last_name']); }
            if (isset($input['email'])) {
                $emailTrim = trim((string)$input['email']);
                if ($newRegNo !== null && $oldUsername !== '' && strcasecmp($emailTrim, "{$oldUsername}@headwaycollege.ac.ke") === 0) {
                    $emailTrim = "{$newRegNo}@headwaycollege.ac.ke";
                }
                $fields[] = 'email = ?';
                $params[] = $emailTrim;
            } elseif ($newRegNo !== null && $oldUsername !== '' && strcasecmp($oldEmail, "{$oldUsername}@headwaycollege.ac.ke") === 0) {
                $fields[] = 'email = ?';
                $params[] = "{$newRegNo}@headwaycollege.ac.ke";
            }
            if (!empty($input['password'])) {
                $fields[] = 'password = ?';
                $params[] = \App\Auth\DjangoPasswordHasher::make($input['password']);
            }

            if (!empty($fields)) {
                $params[] = $id;
                $db->prepare('UPDATE users_user SET ' . implode(', ', $fields) . ' WHERE id = ?')->execute($params);
            }

            if ($newRegNo !== null && $oldRegNo !== '' && strcasecmp($newRegNo, $oldRegNo) !== 0) {
                try {
                    $db->prepare('UPDATE academic_onlineexamattendance SET student_reg_no = ? WHERE student_reg_no = ?')
                       ->execute([$newRegNo, $oldRegNo]);
                } catch (\Throwable $e) {}
            }

            if (isset($input['assigned_units']) && is_array($input['assigned_units'])) {
                $db->prepare('DELETE FROM academic_unit_instructors WHERE user_id = ?')->execute([$id]);
                $ins = $db->prepare('INSERT INTO academic_unit_instructors (unit_id, user_id) VALUES (?, ?)');
                foreach ($input['assigned_units'] as $unitId) {
                    $ins->execute([(int)$unitId, $id]);
                }
            }

            $uStmt = $db->prepare('SELECT * FROM users_user WHERE id = ? LIMIT 1');
            $uStmt->execute([$id]);
            $u = $uStmt->fetch();
            if (!$u) {
                http_response_code(404);
                echo json_encode(['detail' => 'User not found.']);
                return;
            }
            echo json_encode(\App\Serializers::user($u));
        } catch (\Throwable $e) {
            http_response_code(500);
            echo json_encode(['detail' => 'Error updating user: ' . $e->getMessage()]);
        }
    }

    public static function deleteUser(int $id): void {
        try {
            $authHeader = $_SERVER['HTTP_AUTHORIZATION'] ?? '';
            if (!preg_match('/Bearer\s(\S+)/', $authHeader, $matches) || !($payload = JwtService::decode($matches[1]))) {
                http_response_code(401);
                echo json_encode(['detail' => 'Authentication credentials were not provided.']);
                return;
            }
            if (!in_array($payload['role'] ?? '', ['ADMIN', 'MANAGER', 'DIRECTOR'], true)) {
                http_response_code(403);
                echo json_encode(['detail' => 'Admin permission required.']);
                return;
            }

            $db = Database::getConnection();
            $cleanupQueries = [
                'DELETE FROM academic_unit_instructors WHERE user_id = ?',
                'DELETE FROM academic_unitregistration WHERE student_id = ?',
                'UPDATE academic_unitregistration SET approved_by_id = NULL WHERE approved_by_id = ?',
                'DELETE FROM academic_shortcourse_enrollment WHERE student_id = ?',
                'DELETE FROM academic_studynote_progress WHERE student_id = ?',
                'DELETE FROM academic_studentmark WHERE student_id = ?',
                'DELETE FROM notifications_notification WHERE user_id = ?',
                'UPDATE academic_course SET instructor_id = NULL WHERE instructor_id = ?',
                'UPDATE academic_onlineexam SET created_by_id = NULL WHERE created_by_id = ?',
                'UPDATE academic_studynote SET created_by_id = NULL WHERE created_by_id = ?',
                'DELETE FROM poe_core_comment WHERE author_id = ?',
                'DELETE FROM poe_core_activitylog WHERE actor_id = ?',
                'UPDATE poe_core_assessment SET assessor_id = NULL WHERE assessor_id = ?',
                'UPDATE poe_core_portfolio SET verifier_id = NULL WHERE verifier_id = ?',
                'DELETE FROM poe_core_evidence WHERE portfolio_id IN (SELECT id FROM poe_core_portfolio WHERE learner_id = ?)',
                'DELETE FROM poe_core_assessment WHERE portfolio_id IN (SELECT id FROM poe_core_portfolio WHERE learner_id = ?)',
                'DELETE FROM poe_core_comment WHERE portfolio_id IN (SELECT id FROM poe_core_portfolio WHERE learner_id = ?)',
                'DELETE FROM poe_core_activitylog WHERE portfolio_id IN (SELECT id FROM poe_core_portfolio WHERE learner_id = ?)',
                'DELETE FROM poe_core_portfolio WHERE learner_id = ?',
            ];
            foreach ($cleanupQueries as $q) {
                try {
                    $db->prepare($q)->execute([$id]);
                } catch (\Throwable $ignore) {}
            }
            $db->prepare('DELETE FROM users_user WHERE id = ?')->execute([$id]);
            http_response_code(204);
        } catch (\Throwable $e) {
            http_response_code(400);
            echo json_encode(['detail' => 'Could not delete user: ' . $e->getMessage()]);
        }
    }

    public static function bulkEnroll(): void {
        try {
            $authHeader = $_SERVER['HTTP_AUTHORIZATION'] ?? '';
            if (!preg_match('/Bearer\s(\S+)/', $authHeader, $matches) || !($payload = JwtService::decode($matches[1]))) {
                http_response_code(401);
                echo json_encode(['detail' => 'Authentication credentials were not provided.']);
                return;
            }
            if (!in_array($payload['role'] ?? '', ['ADMIN', 'MANAGER', 'DIRECTOR'], true)) {
                http_response_code(403);
                echo json_encode(['detail' => 'Admin permission required.']);
                return;
            }

            $input = json_decode(file_get_contents('php://input'), true) ?: $_POST;
            $students = $input['students'] ?? [];
            $courseId = !empty($input['course']) ? (int)$input['course'] : null;
            $semesterId = !empty($input['semester']) ? (int)$input['semester'] : null;
            $intake = $input['intake'] ?? 'JANUARY';

            $db = Database::getConnection();
            $created = 0;
            foreach ($students as $s) {
                $regNo = trim($s['registration_number'] ?? '');
                $username = trim($s['username'] ?? '') ?: $regNo;
                if (!$username) continue;
                $email = trim($s['email'] ?? '') ?: "{$username}@headwaycollege.ac.ke";
                $password = $regNo ?: $username;

                $chk = $db->prepare('SELECT id FROM users_user WHERE username = ? LIMIT 1');
                $chk->execute([$username]);
                if ($chk->fetch()) continue;

                $hash = \App\Auth\DjangoPasswordHasher::make($password);
                $stmt = $db->prepare('INSERT INTO users_user (username, registration_number, email, password, role, course_id, semester_id, intake, is_active, is_staff, is_superuser, date_joined) 
                                      VALUES (?, ?, ?, ?, "STUDENT", ?, ?, ?, 1, 0, 0, NOW())');
                $stmt->execute([$username, $regNo ?: $username, $email, $hash, $courseId, $semesterId, $intake]);
                $created++;
            }

            echo json_encode(['status' => 'success', 'created' => $created]);
        } catch (\Throwable $e) {
            http_response_code(400);
            echo json_encode(['detail' => 'Error in bulk enrollment: ' . $e->getMessage()]);
        }
    }

    public static function changePassword(): void {
        try {
            $authHeader = $_SERVER['HTTP_AUTHORIZATION'] ?? '';
            if (!preg_match('/Bearer\s(\S+)/', $authHeader, $matches) || !($payload = JwtService::decode($matches[1]))) {
                http_response_code(401);
                echo json_encode(['detail' => 'Authentication credentials were not provided.']);
                return;
            }

            $input = json_decode(file_get_contents('php://input'), true) ?: $_POST;
            $newPassword = $input['new_password'] ?? $input['password'] ?? '';
            $confirmPassword = $input['confirm_password'] ?? $newPassword;

            if (strlen($newPassword) < 6) {
                http_response_code(400);
                echo json_encode(['detail' => 'Password must be at least 6 characters long.']);
                return;
            }
            if ($newPassword !== $confirmPassword) {
                http_response_code(400);
                echo json_encode(['detail' => 'Passwords do not match.']);
                return;
            }

            $db = Database::getConnection();
            $hash = \App\Auth\DjangoPasswordHasher::make($newPassword);
            $db->prepare('UPDATE users_user SET password = ? WHERE id = ?')->execute([$hash, (int)$payload['user_id']]);

            echo json_encode(['detail' => 'Password updated successfully.']);
        } catch (\Throwable $e) {
            http_response_code(500);
            echo json_encode(['detail' => 'Failed to update password.']);
        }
    }

    public static function requestPasswordReset(): void {
        try {
            $input = json_decode(file_get_contents('php://input'), true) ?: $_POST;
            $email = trim($input['email'] ?? '');
            if (!$email) {
                http_response_code(400);
                echo json_encode(['detail' => 'Email address is required.']);
                return;
            }

            $db = Database::getConnection();
            $stmt = $db->prepare('SELECT id, username, email, first_name FROM users_user WHERE LOWER(email) = LOWER(?) LIMIT 1');
            $stmt->execute([$email]);
            $u = $stmt->fetch();

            if ($u) {
                $uidb64 = rtrim(strtr(base64_encode((string)$u['id']), '+/', '-_'), '=');
                $token = JwtService::encode([
                    'user_id' => (int)$u['id'],
                    'purpose' => 'password_reset',
                    'exp' => time() + 3600,
                ]);
                $link = "https://poe.headwaycollege.ac.ke/reset-password/{$uidb64}/{$token}";
                $name = $u['first_name'] ?: $u['username'];
                \App\Utils\Mailer::send(
                    $u['email'],
                    'Headway PoE - Password Reset Request',
                    "Hello {$name},\n\nClick the link below to reset your password (valid for 1 hour):\n{$link}\n\nIf you did not request this, please ignore this email."
                );
            }

            echo json_encode(['detail' => 'If an account with that email exists, a password reset link has been sent.']);
        } catch (\Throwable $e) {
            http_response_code(500);
            echo json_encode(['detail' => 'Failed to process password reset request.']);
        }
    }

    public static function confirmPasswordReset(): void {
        try {
            $input = json_decode(file_get_contents('php://input'), true) ?: $_POST;
            $uidb64 = trim($input['uidb64'] ?? '');
            $token = trim($input['token'] ?? '');
            $newPassword = $input['new_password'] ?? '';

            if (!$uidb64 || !$token || strlen($newPassword) < 6) {
                http_response_code(400);
                echo json_encode(['detail' => 'Invalid reset link or password too short.']);
                return;
            }

            $payload = JwtService::decode($token);
            if (!$payload || ($payload['purpose'] ?? '') !== 'password_reset') {
                http_response_code(400);
                echo json_encode(['detail' => 'Invalid or expired reset token.']);
                return;
            }

            $decodedId = (int)base64_decode(strtr($uidb64, '-_', '+/'));
            if ($decodedId !== (int)($payload['user_id'] ?? 0)) {
                http_response_code(400);
                echo json_encode(['detail' => 'Invalid reset link user mismatch.']);
                return;
            }

            $db = Database::getConnection();
            $hash = \App\Auth\DjangoPasswordHasher::make($newPassword);
            $db->prepare('UPDATE users_user SET password = ? WHERE id = ?')->execute([$hash, $decodedId]);

            echo json_encode(['detail' => 'Your password has been reset successfully. You can now sign in.']);
        } catch (\Throwable $e) {
            http_response_code(400);
            echo json_encode(['detail' => 'Failed to reset password.']);
        }
    }

    public static function exportStudentsCsv(): void {
        try {
            $db = Database::getConnection();
            $stmt = $db->query("SELECT u.registration_number, u.username, u.first_name, u.last_name, u.email, c.name as course_name, u.intake 
                                FROM users_user u 
                                LEFT JOIN academic_course c ON u.course_id = c.id 
                                WHERE u.role = 'STUDENT' 
                                ORDER BY u.registration_number ASC");

            $out = fopen('php://temp', 'r+');
            fputcsv($out, ['Registration Number', 'Username', 'First Name', 'Last Name', 'Email', 'Course', 'Intake']);
            while ($r = $stmt->fetch()) {
                fputcsv($out, [
                    $r['registration_number'] ?: '',
                    $r['username'] ?: '',
                    $r['first_name'] ?: '',
                    $r['last_name'] ?: '',
                    $r['email'] ?: '',
                    $r['course_name'] ?: 'Unassigned',
                    $r['intake'] ?: '',
                ]);
            }
            rewind($out);
            $csv = stream_get_contents($out);
            fclose($out);

            \App\Http\App::sendFile($csv, 'all_students.csv', 'text/csv');
        } catch (\Throwable $e) {
            http_response_code(500);
            echo json_encode(['detail' => 'Error exporting CSV: ' . $e->getMessage()]);
        }
    }

    public static function exportInstructorsPdf(): void {
        try {
            $db = Database::getConnection();
            $stmt = $db->query("SELECT u.username, u.first_name, u.last_name, u.email, c.name as course_name 
                                FROM users_user u 
                                LEFT JOIN academic_course c ON u.course_id = c.id 
                                WHERE u.role = 'INSTRUCTOR' 
                                ORDER BY u.first_name, u.last_name, u.username");
            $rows = [];
            while ($r = $stmt->fetch()) {
                $name = trim(($r['first_name'] ?? '') . ' ' . ($r['last_name'] ?? '')) ?: $r['username'];
                $rows[] = [$name, $r['username'], $r['email'] ?: '-', $r['course_name'] ?: 'General'];
            }

            $pdfBytes = \App\Utils\Pdf::table('Instructors Register', 'Headway College PoE System', ['Full Name', 'Username', 'Email', 'Course'], $rows);
            \App\Http\App::sendFile($pdfBytes, 'instructors_list.pdf', 'application/pdf');
        } catch (\Throwable $e) {
            http_response_code(500);
            echo json_encode(['detail' => 'Error exporting PDF: ' . $e->getMessage()]);
        }
    }
}

