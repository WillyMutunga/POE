<?php
namespace App\Controllers;

class MediaController {
    public static function serve(string $rawPath): void {
        // Decode and clean up path
        $path = urldecode($rawPath);
        // Remove leading slashes, api/, media/ prefixes if duplicated
        $path = preg_replace('#^/*(api/)?(media/)?#', '', $path);
        // Prevent directory traversal attacks
        $path = str_replace(["\0", '..'], '', $path);
        $path = ltrim($path, '/');

        if (empty($path)) {
            http_response_code(400);
            header("Content-Type: application/json; charset=UTF-8");
            echo json_encode(['detail' => 'Invalid media path requested.']);
            exit;
        }

        // Potential subpaths to test
        $subPaths = [$path];
        if (!str_starts_with($path, 'evidence/')) {
            $subPaths[] = 'evidence/' . $path;
        } else {
            $subPaths[] = substr($path, 9);
        }
        if (!str_starts_with($path, 'exams/')) {
            $subPaths[] = 'exams/' . $path;
        } else {
            $subPaths[] = substr($path, 6);
        }

        // Potential base directories to look into across different deployment layouts
        $docRoot = rtrim($_SERVER['DOCUMENT_ROOT'] ?? '', '/\\');
        $homeDir = dirname(__DIR__, 4);
        $baseDirs = [
            // 1. PHP public media / uploads (where new PHP uploads go)
            __DIR__ . '/../../public/media/',
            __DIR__ . '/../../public/uploads/',
            // 2. Direct media/ folder relative to backend_php
            dirname(__DIR__, 2) . '/media/',
            dirname(__DIR__, 2) . '/uploads/',
            // 3. Root poe web directory media / backend/media (where Django stored them)
            dirname(__DIR__, 3) . '/media/',
            dirname(__DIR__, 3) . '/backend/media/',
            dirname(__DIR__, 3) . '/poe/backend/media/',
            dirname(__DIR__, 3) . '/poe/media/',
            // 4. Document root relative paths
            $docRoot ? $docRoot . '/media/' : '',
            $docRoot ? dirname($docRoot) . '/media/' : '',
            $docRoot ? dirname($docRoot) . '/backend/media/' : '',
            $docRoot ? dirname($docRoot) . '/poe_backend/media/' : '',
            // 5. Production absolute cPanel paths
            '/home1/headwayc/poe.headwaycollege.ac.ke/media/',
            '/home1/headwayc/poe.headwaycollege.ac.ke/backend_php/public/media/',
            '/home1/headwayc/poe.headwaycollege.ac.ke/backend/media/',
            '/home1/headwayc/poe_backend/media/',
            '/home1/headwayc/backend/media/',
            '/home1/headwayc/media/',
            // 6. Local development fallback
            'C:/Users/hp/Desktop/POE/backend/media/',
            'C:/Users/hp/Desktop/POE/backend_php/public/media/',
        ];

        // Dynamically discover any media/ directories under the account home directory
        if ($homeDir && is_dir($homeDir)) {
            $baseDirs[] = $homeDir . '/media/';
            $discovered = array_merge(
                glob($homeDir . '/*/media', GLOB_ONLYDIR) ?: [],
                glob($homeDir . '/*/*/media', GLOB_ONLYDIR) ?: [],
                glob($homeDir . '/*/*/*/media', GLOB_ONLYDIR) ?: []
            );
            foreach ($discovered as $d) {
                $baseDirs[] = rtrim($d, '/') . '/';
            }
        }
        $baseDirs = array_values(array_unique(array_filter($baseDirs)));

        $foundFile = null;
        foreach ($baseDirs as $dir) {
            $dir = rtrim($dir, '/') . '/';
            foreach ($subPaths as $sub) {
                $candidate = $dir . $sub;
                if (is_file($candidate) && file_exists($candidate)) {
                    $foundFile = $candidate;
                    break 2;
                }
            }
        }

        if (!$foundFile) {
            http_response_code(404);
            header("Content-Type: application/json; charset=UTF-8");
            echo json_encode([
                'detail' => 'Evidence file not found on server.',
                'requested' => $path,
            ]);
            exit;
        }

        // Determine MIME type
        $ext = strtolower(pathinfo($foundFile, PATHINFO_EXTENSION));
        $mimeTypes = [
            'jpg'  => 'image/jpeg',
            'jpeg' => 'image/jpeg',
            'png'  => 'image/png',
            'gif'  => 'image/gif',
            'webp' => 'image/webp',
            'svg'  => 'image/svg+xml',
            'pdf'  => 'application/pdf',
            'mp4'  => 'video/mp4',
            'm4v'  => 'video/mp4',
            'webm' => 'video/webm',
            'ogg'  => 'video/ogg',
            'mov'  => 'video/quicktime',
            'mkv'  => 'video/x-matroska',
            '3gp'  => 'video/3gpp',
            'avi'  => 'video/x-msvideo',
            'mp3'  => 'audio/mpeg',
            'wav'  => 'audio/wav',
            'txt'  => 'text/plain',
            'doc'  => 'application/msword',
            'docx' => 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
            'xls'  => 'application/vnd.ms-excel',
            'xlsx' => 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        ];

        $mime = $mimeTypes[$ext] ?? null;
        if (!$mime && function_exists('mime_content_type')) {
            $detected = @mime_content_type($foundFile);
            if ($detected) {
                $mime = $detected;
            }
        }
        if (!$mime) {
            $mime = 'application/octet-stream';
        }

        // Clean any previously started output buffers
        while (ob_get_level()) {
            ob_end_clean();
        }

        $fileSize = filesize($foundFile);
        $fileName = basename($foundFile);

        // Send headers
        header_remove('Content-Type');
        header("Access-Control-Allow-Origin: *");
        header("Access-Control-Allow-Methods: GET, HEAD, OPTIONS");
        header("Access-Control-Allow-Headers: Content-Type, Authorization, Range");
        header("Access-Control-Expose-Headers: Content-Length, Content-Range, Content-Disposition, Accept-Ranges");
        header("Content-Type: {$mime}");
        header('Content-Disposition: inline; filename="' . $fileName . '"');
        header("Cache-Control: public, max-age=86400");
        header("Accept-Ranges: bytes");

        // Handle HTTP Range Requests (essential for video players & large PDFs)
        if (isset($_SERVER['HTTP_RANGE'])) {
            if (preg_match('/bytes=\h*(\d+)-(\d*)[\D.*]?/i', $_SERVER['HTTP_RANGE'], $matches)) {
                $start = (int)$matches[1];
                $end = !empty($matches[2]) ? (int)$matches[2] : ($fileSize - 1);
                if ($start > $end || $start >= $fileSize) {
                    http_response_code(416);
                    header("Content-Range: bytes */{$fileSize}");
                    exit;
                }
                $length = $end - $start + 1;
                http_response_code(206);
                header("Content-Range: bytes {$start}-{$end}/{$fileSize}");
                header("Content-Length: {$length}");

                $fp = fopen($foundFile, 'rb');
                fseek($fp, $start);
                $buffer = 1024 * 64;
                while (!feof($fp) && ($pos = ftell($fp)) <= $end) {
                    if ($pos + $buffer > $end) {
                        $buffer = $end - $pos + 1;
                    }
                    echo fread($fp, $buffer);
                    flush();
                }
                fclose($fp);
                exit;
            }
        }

        header("Content-Length: {$fileSize}");
        readfile($foundFile);
        exit;
    }
}
