<?php
// CORS headers for React frontend
header("Access-Control-Allow-Origin: *");
header("Access-Control-Allow-Methods: GET, POST, PUT, PATCH, DELETE, OPTIONS");
header("Access-Control-Allow-Headers: Content-Type, Authorization, X-Requested-With, Range");
header("Access-Control-Expose-Headers: Content-Length, Content-Range, Content-Disposition, Accept-Ranges");

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    http_response_code(200);
    exit;
}

// Simple PSR-4 style autoloader
spl_autoload_register(function ($class) {
    $prefix = 'App\\';
    $base_dir = __DIR__ . '/../src/';

    $len = strlen($prefix);
    if (strncmp($prefix, $class, $len) !== 0) {
        return;
    }

    $relative_class = substr($class, $len);
    $file = $base_dir . str_replace('\\', '/', $relative_class) . '.php';

    if (file_exists($file)) {
        require_once $file;
    }
});

// Load .env if present
$envFile = __DIR__ . '/../.env';
if (file_exists($envFile)) {
    $lines = file($envFile, FILE_IGNORE_NEW_LINES | FILE_SKIP_EMPTY_LINES);
    foreach ($lines as $line) {
        if (str_starts_with(trim($line), '#') || !str_contains($line, '=')) continue;
        [$name, $value] = explode('=', $line, 2);
        putenv(trim($name) . '=' . trim($value));
    }
}

// Media file direct streaming handler
if (!empty($_GET['media_path'])) {
    \App\Controllers\MediaController::serve($_GET['media_path']);
    exit;
}

$rawReqPath = parse_url($_SERVER['REQUEST_URI'] ?? '', PHP_URL_PATH) ?: '';
if (preg_match('#/(?:api/)?media/(.+)$#', $rawReqPath, $mediaMatches)) {
    \App\Controllers\MediaController::serve($mediaMatches[1]);
    exit;
}

// Set default Content-Type for all API JSON endpoints
header("Content-Type: application/json; charset=UTF-8");

// Parse request path
$uri = parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH);
$method = $_SERVER['REQUEST_METHOD'];

// Strip prefix for any deployment context
$uri = preg_replace('#^/(poe/backend_php/public/|poe/backend_php/|poe_backend/api/|poe_backend/|api/)#', '/', $uri);
$uri = rtrim($uri, '/') ?: '/';

// Router mapping
switch (true) {
    // Direct media route fallback
    case (str_starts_with($uri, '/media/') || str_starts_with($uri, '/uploads/')) && $method === 'GET':
        \App\Controllers\MediaController::serve(ltrim($uri, '/'));
        break;
    // Health check
    case $uri === '/' || $uri === '/health':
        echo json_encode([
            'status' => 'online',
            'engine' => 'Headway PoE PHP Backend v1.0',
            'php_version' => PHP_VERSION,
            'time' => date('Y-m-d H:i:s')
        ]);
        break;

    // Authentication & User Routes
    case $uri === '/users/login' && $method === 'POST':
        \App\Controllers\AuthController::login();
        break;

    case ($uri === '/users/token/refresh' || $uri === '/token/refresh') && $method === 'POST':
        \App\Controllers\AuthController::refreshToken();
        break;

    case $uri === '/users/profile' && $method === 'GET':
        \App\Controllers\AuthController::profile();
        break;

    case $uri === '/users/profile' && ($method === 'PATCH' || $method === 'PUT'):
        \App\Controllers\AuthController::updateProfile();
        break;

    case ($uri === '/users/list-all' || $uri === '/users') && $method === 'GET':
        \App\Controllers\AuthController::listAll();
        break;

    case $uri === '/users/my-students' && $method === 'GET':
        \App\Controllers\AuthController::myStudents();
        break;

    case $uri === '/users/create' && $method === 'POST':
        \App\Controllers\AuthController::createUser();
        break;

    case preg_match('#^/users/update/(\d+)$#', $uri, $m) && ($method === 'PATCH' || $method === 'PUT'):
        \App\Controllers\AuthController::updateUser((int)$m[1]);
        break;

    case preg_match('#^/users/delete/(\d+)$#', $uri, $m) && $method === 'DELETE':
        \App\Controllers\AuthController::deleteUser((int)$m[1]);
        break;

    case $uri === '/users/bulk-enroll' && $method === 'POST':
        \App\Controllers\AuthController::bulkEnroll();
        break;

    case $uri === '/users/change-password' && ($method === 'PUT' || $method === 'POST'):
        \App\Controllers\AuthController::changePassword();
        break;

    case $uri === '/users/password-reset' && $method === 'POST':
        \App\Controllers\AuthController::requestPasswordReset();
        break;

    case $uri === '/users/password-reset/confirm' && $method === 'POST':
        \App\Controllers\AuthController::confirmPasswordReset();
        break;

    case $uri === '/users/export-students-pdf' && $method === 'GET':
        \App\Controllers\AuthController::exportStudentsPdf();
        break;

    case $uri === '/users/export-students' && $method === 'GET':
        \App\Controllers\AuthController::exportStudentsCsv();
        break;

    case $uri === '/users/export-instructors-pdf' && $method === 'GET':
        \App\Controllers\AuthController::exportInstructorsPdf();
        break;

    // Academic Routes - Schools, Courses, Semesters
    case $uri === '/academic/schools' && $method === 'GET':
        \App\Controllers\AcademicController::listSchools();
        break;

    case $uri === '/academic/schools' && $method === 'POST':
        \App\Controllers\AcademicController::createSchool();
        break;

    case preg_match('#^/academic/schools/(\d+)$#', $uri, $m) && ($method === 'PATCH' || $method === 'PUT'):
        \App\Controllers\AcademicController::updateSchool((int)$m[1]);
        break;

    case preg_match('#^/academic/schools/(\d+)$#', $uri, $m) && $method === 'DELETE':
        \App\Controllers\AcademicController::deleteSchool((int)$m[1]);
        break;

    case $uri === '/academic/courses' && $method === 'GET':
        \App\Controllers\AcademicController::listCourses();
        break;

    case $uri === '/academic/courses' && $method === 'POST':
        \App\Controllers\AcademicController::createCourse();
        break;

    case preg_match('#^/academic/courses/(\d+)$#', $uri, $m) && ($method === 'PATCH' || $method === 'PUT'):
        \App\Controllers\AcademicController::updateCourse((int)$m[1]);
        break;

    case preg_match('#^/academic/courses/(\d+)$#', $uri, $m) && $method === 'DELETE':
        \App\Controllers\AcademicController::deleteCourse((int)$m[1]);
        break;

    case $uri === '/academic/semesters' && $method === 'GET':
        \App\Controllers\AcademicController::listSemesters();
        break;

    case $uri === '/academic/semesters' && $method === 'POST':
        \App\Controllers\AcademicController::createSemester();
        break;

    case preg_match('#^/academic/semesters/(\d+)$#', $uri, $m) && ($method === 'PATCH' || $method === 'PUT'):
        \App\Controllers\AcademicController::updateSemester((int)$m[1]);
        break;

    case preg_match('#^/academic/semesters/(\d+)$#', $uri, $m) && $method === 'DELETE':
        \App\Controllers\AcademicController::deleteSemester((int)$m[1]);
        break;

    // Academic Routes - Units
    case $uri === '/academic/units/my_units' && $method === 'GET':
        \App\Controllers\AcademicController::myUnits();
        break;

    case $uri === '/academic/units/registration_list' && $method === 'GET':
        \App\Controllers\AcademicController::registrationList();
        break;

    case $uri === '/academic/units/student_units_for_assignment' && $method === 'GET':
        \App\Controllers\AcademicController::studentUnitsForAssignment();
        break;

    case $uri === '/academic/units/bulk_create' && $method === 'POST':
        \App\Controllers\AcademicController::bulkCreateUnits();
        break;

    case $uri === '/academic/units' && $method === 'GET':
        \App\Controllers\AcademicController::listUnits();
        break;

    case $uri === '/academic/units' && $method === 'POST':
        \App\Controllers\AcademicController::createUnit();
        break;

    case preg_match('#^/academic/units/(\d+)$#', $uri, $m) && $method === 'GET':
        \App\Controllers\AcademicController::getUnit((int)$m[1]);
        break;

    case preg_match('#^/academic/units/(\d+)$#', $uri, $m) && ($method === 'PATCH' || $method === 'PUT'):
        \App\Controllers\AcademicController::updateUnit((int)$m[1]);
        break;

    case preg_match('#^/academic/units/(\d+)$#', $uri, $m) && $method === 'DELETE':
        \App\Controllers\AcademicController::deleteUnit((int)$m[1]);
        break;

    case preg_match('#^/academic/units/(\d+)/get_components$#', $uri, $m) && $method === 'GET':
        \App\Controllers\AcademicController::getComponents((int)$m[1]);
        break;

    case preg_match('#^/academic/units/(\d+)/save_components$#', $uri, $m) && $method === 'POST':
        \App\Controllers\AcademicController::saveComponents((int)$m[1]);
        break;

    case preg_match('#^/academic/units/(\d+)/assign_semester$#', $uri, $m) && $method === 'POST':
        \App\Controllers\AcademicController::assignSemester((int)$m[1]);
        break;

    case preg_match('#^/academic/units/(\d+)/enroll_students$#', $uri, $m) && $method === 'POST':
        \App\Controllers\AcademicController::enrollStudents((int)$m[1]);
        break;

    case preg_match('#^/academic/units/(\d+)/remove_student$#', $uri, $m) && $method === 'POST':
        \App\Controllers\AcademicController::removeStudent((int)$m[1]);
        break;

    case $uri === '/academic/elements' && $method === 'POST':
        \App\Controllers\AcademicController::createElement();
        break;

    case preg_match('#^/academic/elements/(\d+)$#', $uri, $m) && $method === 'DELETE':
        \App\Controllers\AcademicController::deleteElement((int)$m[1]);
        break;

    // Academic Routes - Registrations
    case $uri === '/academic/registrations' && $method === 'GET':
        \App\Controllers\AcademicController::listRegistrations();
        break;

    case $uri === '/academic/registrations/bulk_register' && $method === 'POST':
        \App\Controllers\AcademicController::bulkRegister();
        break;

    case $uri === '/academic/registrations/direct_assign' && $method === 'POST':
        \App\Controllers\AcademicController::directAssign();
        break;

    case $uri === '/academic/registrations/bulk_assign_students' && $method === 'POST':
        \App\Controllers\AcademicController::bulkAssignStudents();
        break;

    case $uri === '/academic/registrations/bulk_approve' && $method === 'POST':
        \App\Controllers\AcademicController::bulkApprove();
        break;

    case $uri === '/academic/registrations/bulk_reject' && $method === 'POST':
        \App\Controllers\AcademicController::bulkReject();
        break;

    case preg_match('#^/academic/registrations/(\d+)/approve$#', $uri, $m) && $method === 'POST':
        \App\Controllers\AcademicController::approveRegistration((int)$m[1]);
        break;

    case preg_match('#^/academic/registrations/(\d+)/reject$#', $uri, $m) && $method === 'POST':
        \App\Controllers\AcademicController::rejectRegistration((int)$m[1]);
        break;

    // Academic Routes - Sessions, Exams & Grading
    case $uri === '/academic/sessions' && $method === 'POST':
        \App\Controllers\AcademicController::createSession();
        break;

    case $uri === '/academic/sessions/lock_session' && $method === 'POST':
        \App\Controllers\AcademicController::lockSession();
        break;

    case $uri === '/academic/exams' && $method === 'GET':
        \App\Controllers\AcademicController::listExams();
        break;

    case $uri === '/academic/exams' && $method === 'POST':
        \App\Controllers\AcademicController::createExam();
        break;

    case preg_match('#^/academic/exams/(\d+)$#', $uri, $m) && $method === 'DELETE':
        \App\Controllers\AcademicController::deleteExam((int)$m[1]);
        break;

    case ($uri === '/academic/grading-systems' || $uri === '/academic/grading') && $method === 'GET':
        \App\Controllers\AcademicController::listGradingSystems();
        break;

    case ($uri === '/academic/grading-systems' || $uri === '/academic/grading') && $method === 'POST':
        \App\Controllers\AcademicController::createGradingSystem();
        break;

    case preg_match('#^/academic/grading-systems/(\d+)/add_range$#', $uri, $m) && $method === 'POST':
        \App\Controllers\AcademicController::addGradeRange((int)$m[1]);
        break;

    case preg_match('#^/academic/grading-systems/(\d+)/delete_range$#', $uri, $m) && $method === 'POST':
        \App\Controllers\AcademicController::deleteGradeRange((int)$m[1]);
        break;

    case $uri === '/academic/rubrics' && $method === 'GET':
        \App\Controllers\AcademicController::listRubrics();
        break;

    case $uri === '/academic/student-marks' && $method === 'GET':
        \App\Controllers\AcademicController::listStudentMarks();
        break;

    case $uri === '/academic/student-marks/enter_marks' && $method === 'POST':
        \App\Controllers\AcademicController::enterMarks();
        break;

    case $uri === '/academic/student-marks/provisional_results_pdf' && $method === 'GET':
        \App\Controllers\AcademicController::provisionalResultsPdf();
        break;

    // PoE Evidence & Portfolio Routes
    case $uri === '/poe/portfolios' && $method === 'GET':
        \App\Controllers\PoeController::listPortfolios();
        break;

    case $uri === '/poe/portfolios' && $method === 'POST':
        \App\Controllers\PoeController::createPortfolio();
        break;

    case preg_match('#^/poe/portfolios/(\d+)$#', $uri, $m) && $method === 'GET':
        \App\Controllers\PoeController::getPortfolio((int)$m[1]);
        break;

    case preg_match('#^/poe/portfolios/(\d+)$#', $uri, $m) && ($method === 'PATCH' || $method === 'PUT'):
        \App\Controllers\PoeController::updatePortfolio((int)$m[1]);
        break;

    case preg_match('#^/poe/portfolios/(\d+)$#', $uri, $m) && $method === 'DELETE':
        \App\Controllers\PoeController::deletePortfolio((int)$m[1]);
        break;

    case preg_match('#^/poe/portfolios/(\d+)/verify$#', $uri, $m) && $method === 'POST':
        \App\Controllers\PoeController::verifyPortfolio((int)$m[1]);
        break;

    case preg_match('#^/poe/portfolios/(\d+)/download_pdf$#', $uri, $m) && $method === 'GET':
        \App\Controllers\PoeController::downloadPdf((int)$m[1]);
        break;

    case $uri === '/poe/evidence' && $method === 'POST':
        \App\Controllers\PoeController::createEvidence();
        break;

    case $uri === '/poe/evidence/chunk' && $method === 'POST':
        \App\Controllers\PoeController::uploadEvidenceChunk();
        break;

    case preg_match('#^/poe/evidence/(\d+)$#', $uri, $m) && $method === 'PATCH':
        \App\Controllers\PoeController::updateEvidence((int)$m[1]);
        break;

    case preg_match('#^/poe/evidence/(\d+)$#', $uri, $m) && $method === 'DELETE':
        \App\Controllers\PoeController::deleteEvidence((int)$m[1]);
        break;

    case $uri === '/poe/assessments' && $method === 'POST':
        \App\Controllers\PoeController::createAssessment();
        break;

    case $uri === '/poe/comments' && $method === 'POST':
        \App\Controllers\PoeController::createComment();
        break;

    case $uri === '/poe/poe-management-analytics' && $method === 'GET':
        \App\Controllers\PoeController::getManagementAnalytics();
        break;

    case $uri === '/poe/reports-analytics' && $method === 'GET':
        \App\Controllers\PoeController::getReportsAnalytics();
        break;

    // Short Course Routes
    case $uri === '/academic/short-courses' && $method === 'GET':
        \App\Controllers\AcademicController::listShortCourses();
        break;

    case preg_match('#^/academic/short-courses/(\d+)/enroll$#', $uri, $m) && $method === 'POST':
        \App\Controllers\AcademicController::enrollShortCourseStudents((int)$m[1]);
        break;

    case preg_match('#^/academic/short-courses/(\d+)/remove-student$#', $uri, $m) && $method === 'POST':
        \App\Controllers\AcademicController::removeShortCourseStudent((int)$m[1]);
        break;

    case preg_match('#^/academic/short-courses/(\d+)/issue-certificates$#', $uri, $m) && $method === 'POST':
        \App\Controllers\CertificateController::issueShortCourseCertificates((int)$m[1]);
        break;

    // Online Exam Routes
    case $uri === '/academic/online-exams/ai-generate' && $method === 'POST':
        \App\Controllers\ExamController::aiGenerateQuestions();
        break;

    case $uri === '/academic/online-exams/my-pending' && $method === 'GET':
        \App\Controllers\ExamController::myPending();
        break;

    case $uri === '/academic/online-exams/my-history' && $method === 'GET':
        \App\Controllers\ExamController::myHistory();
        break;

    case preg_match('#^/academic/online-exams/(\d+)/import-students$#', $uri, $m) && $method === 'POST':
        \App\Controllers\ExamController::importCourseStudents((int)$m[1]);
        break;

    case preg_match('#^/academic/online-exams/(\d+)/reset-attempt$#', $uri, $m) && $method === 'POST':
        \App\Controllers\ExamController::resetAttempt((int)$m[1]);
        break;

    case preg_match('#^/academic/online-exams/(\d+)/grade-submission$#', $uri, $m) && $method === 'POST':
        \App\Controllers\ExamController::gradeSubmission((int)$m[1]);
        break;

    case $uri === '/academic/online-exams' && $method === 'GET':
        \App\Controllers\ExamController::listOnlineExams();
        break;

    case $uri === '/academic/online-exams' && $method === 'POST':
        \App\Controllers\ExamController::createOnlineExam();
        break;

    case preg_match('#^/academic/online-exams/(\d+)$#', $uri, $m) && $method === 'GET':
        \App\Controllers\ExamController::getExamDetails((int)$m[1]);
        break;

    case preg_match('#^/academic/online-exams/(\d+)$#', $uri, $m) && ($method === 'PUT' || $method === 'PATCH'):
        \App\Controllers\ExamController::updateOnlineExam((int)$m[1]);
        break;

    case preg_match('#^/academic/online-exams/(\d+)$#', $uri, $m) && $method === 'DELETE':
        \App\Controllers\ExamController::deleteOnlineExam((int)$m[1]);
        break;

    case preg_match('#^/academic/online-exams/(\d+)/attendance$#', $uri, $m) && $method === 'GET':
        \App\Controllers\ExamController::listAttendance((int)$m[1]);
        break;

    case preg_match('#^/academic/online-exams/(\d+)/attendance$#', $uri, $m) && $method === 'POST':
        \App\Controllers\ExamController::addAttendance((int)$m[1]);
        break;

    case preg_match('#^/academic/online-exams/(\d+)/remove-attendance$#', $uri, $m) && $method === 'DELETE':
        \App\Controllers\ExamController::removeAttendance((int)$m[1]);
        break;

    case preg_match('#^/academic/online-exams/(\d+)/start$#', $uri, $m) && $method === 'POST':
        \App\Controllers\ExamController::startExam((int)$m[1]);
        break;

    case preg_match('#^/academic/online-exams/(\d+)/submit$#', $uri, $m) && $method === 'POST':
        \App\Controllers\ExamController::submitExam((int)$m[1]);
        break;

    // Study Notes Routes (AI Humanized & PDF Modularization)
    case $uri === '/academic/notes/ai-generate' && $method === 'POST':
        \App\Controllers\NotesController::aiGenerateNotes();
        break;

    case $uri === '/academic/notes/upload-pdf' && $method === 'POST':
        \App\Controllers\NotesController::uploadPdfNotes();
        break;

    case $uri === '/academic/notes' && $method === 'GET':
        \App\Controllers\NotesController::listNotes();
        break;

    case $uri === '/academic/notes' && $method === 'POST':
        \App\Controllers\NotesController::createNote();
        break;

    case preg_match('#^/academic/notes/(\d+)$#', $uri, $m) && $method === 'GET':
        \App\Controllers\NotesController::getNote((int)$m[1]);
        break;

    case preg_match('#^/academic/notes/(\d+)$#', $uri, $m) && ($method === 'PUT' || $method === 'PATCH'):
        \App\Controllers\NotesController::updateNote((int)$m[1]);
        break;

    case preg_match('#^/academic/notes/(\d+)$#', $uri, $m) && $method === 'DELETE':
        \App\Controllers\NotesController::deleteNote((int)$m[1]);
        break;

    case preg_match('#^/academic/notes/(\d+)/progress$#', $uri, $m) && $method === 'POST':
        \App\Controllers\NotesController::toggleSectionProgress((int)$m[1]);
        break;

    case preg_match('#^/academic/notes/(\d+)/student-progress$#', $uri, $m) && $method === 'GET':
        \App\Controllers\NotesController::getNoteStudentProgress((int)$m[1]);
        break;

    // Notifications Routes
    case $uri === '/notifications' && $method === 'GET':
        \App\Controllers\NotificationController::list();
        break;

    case $uri === '/notifications/mark_all_as_read' && $method === 'POST':
        \App\Controllers\NotificationController::markAllRead();
        break;

    case preg_match('#^/notifications/(\d+)$#', $uri, $m) && $method === 'GET':
        \App\Controllers\NotificationController::get((int)$m[1]);
        break;

    case preg_match('#^/notifications/(\d+)/mark_as_read$#', $uri, $m) && $method === 'POST':
        \App\Controllers\NotificationController::markRead((int)$m[1]);
        break;

    // Certificate Routes
    case $uri === '/academic/certificates' && $method === 'GET':
        \App\Controllers\CertificateController::listCertificates();
        break;

    case $uri === '/academic/certificates' && $method === 'POST':
        \App\Controllers\CertificateController::createCertificate();
        break;

    case preg_match('#^/academic/certificates/(\d+)$#', $uri, $m) && ($method === 'PUT' || $method === 'PATCH'):
        \App\Controllers\CertificateController::updateCertificate((int)$m[1]);
        break;

    case preg_match('#^/academic/certificates/(\d+)$#', $uri, $m) && $method === 'DELETE':
        \App\Controllers\CertificateController::deleteCertificate((int)$m[1]);
        break;

    case $uri === '/academic/certificate-templates' && $method === 'GET':
        \App\Controllers\CertificateController::getTemplate();
        break;

    case $uri === '/academic/certificate-templates' && $method === 'POST':
        \App\Controllers\CertificateController::saveTemplate();
        break;

    case preg_match('#^/academic/certificate-templates/(\d+)$#', $uri, $m) && ($method === 'PUT' || $method === 'PATCH'):
        \App\Controllers\CertificateController::saveTemplate((int)$m[1]);
        break;

    case preg_match('#^/academic/certificates/(\d+)/download-pdf$#', $uri, $m) && $method === 'GET':
        \App\Controllers\CertificateController::downloadPdf((int)$m[1]);
        break;

    default:
        http_response_code(404);
        echo json_encode([
            'detail' => "Route {$method} {$uri} not found on PHP backend."
        ]);
        break;
}
