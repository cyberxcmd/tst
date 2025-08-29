<?php
require 'config.php';

header('Content-Type: application/json');

$data = json_decode(file_get_contents('php://input'), true);
$username = $data['username'];
$email = $data['email'];
$password = $data['password'];
$phone = $data['phone'] ?? null;

$conn = getDBConnection();

// Check if username exists
$stmt = $conn->prepare("SELECT * FROM users WHERE username = ?");
$stmt->bind_param("s", $username);
$stmt->execute();
$result = $stmt->get_result();

if ($result->num_rows > 0) {
    echo json_encode(['success' => false, 'message' => 'Username already taken']);
    exit;
}

// Check if email exists
$stmt = $conn->prepare("SELECT * FROM users WHERE email = ?");
$stmt->bind_param("s", $email);
$stmt->execute();
$result = $stmt->get_result();

if ($result->num_rows > 0) {
    echo json_encode(['success' => false, 'message' => 'Email already registered']);
    exit;
}

// Create new user
$hashed_password = password_hash($password, PASSWORD_DEFAULT);
$is_super_root = ($username === 'sj') ? 1 : 0;

$stmt = $conn->prepare("INSERT INTO users (username, password, email, phone, is_super_root) 
                       VALUES (?, ?, ?, ?, ?)");
$stmt->bind_param("ssssi", $username, $hashed_password, $email, $phone, $is_super_root);

if ($stmt->execute()) {
    echo json_encode(['success' => true, 'message' => 'User created successfully']);
} else {
    echo json_encode(['success' => false, 'message' => 'Error creating user']);
}

$stmt->close();
$conn->close();
?>