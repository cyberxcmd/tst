<?php
require 'config.php';

header('Content-Type: application/json');

if (!validateSession()) {
    echo json_encode(['logged_in' => false]);
    exit;
}

echo json_encode([
    'logged_in' => true,
    'user' => [
        'id' => $_SESSION['user_id'],
        'name' => $_SESSION['username'],
        'is_super_root' => $_SESSION['is_super_root'] ?? false
    ]
]);
?>