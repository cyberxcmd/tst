<?php
require 'config.php';

header('Content-Type: application/json');

try {
    // 1. Validate session
    if (!validateSession() || !isset($_SESSION['user_id'])) {
        throw new Exception('Not authenticated', 401);
    }

    // 2. Get input
    $input = json_decode(file_get_contents('php://input'), true);
    if (json_last_error() !== JSON_ERROR_NONE) {
        throw new Exception('Invalid JSON', 400);
    }

    // 3. Validate room name
    $roomName = trim($input['name'] ?? '');
    if (empty($roomName) || strlen($roomName) > 50) {
        throw new Exception('Room name must be 1-50 characters', 400);
    }

    // 4. Get DB connection
    $conn = getDBConnection();
    if ($conn->connect_error) {
        throw new Exception('DB connection failed', 500);
    }

    // 5. Generate UNIQUE room ID
    $roomId = '';
    $attempts = 0;
    do {
        $roomId = strtoupper(bin2hex(random_bytes(3)));
        $check = $conn->prepare("SELECT id FROM rooms WHERE id = ?");
        $check->bind_param("s", $roomId);
        $check->execute();
        $attempts++;
    } while ($check->get_result()->num_rows > 0 && $attempts < 5);

    if ($attempts >= 5) {
        throw new Exception('Failed to generate room ID', 500);
    }

    // 6. Get creator username
    $creatorQuery = $conn->prepare("SELECT username FROM users WHERE id = ?");
    $creatorQuery->bind_param("i", $_SESSION['user_id']);
    $creatorQuery->execute();
    $creator = $creatorQuery->get_result()->fetch_assoc();

    if (!$creator) {
        throw new Exception('User not found', 404);
    }

    // 7. Create room (TRANSACTION)
    $conn->begin_transaction();

    try {
        // Insert room
        $stmt = $conn->prepare("INSERT INTO rooms (id, name, creator, creator_id, is_public) VALUES (?, ?, ?, ?, ?)");
        $stmt->bind_param("sssii", $roomId, $roomName, $creator['username'], $_SESSION['user_id'], (int)$input['is_public'] ?? 1);
        $stmt->execute();

        // Add creator to members
        $memberStmt = $conn->prepare("INSERT INTO room_members (room_id, user_id, username) VALUES (?, ?, ?)");
        $memberStmt->bind_param("sis", $roomId, $_SESSION['user_id'], $creator['username']);
        $memberStmt->execute();

        $conn->commit();
    } catch (Exception $e) {
        $conn->rollback();
        throw $e;
    }

    // 8. Return success
    echo json_encode([
        'success' => true,
        'room' => [
            'id' => $roomId,
            'name' => $roomName,
            'creator' => $creator['username'],
            'creator_id' => $_SESSION['user_id'],
            'is_public' => (bool)($input['is_public'] ?? true),
            'created_at' => date('Y-m-d H:i:s')
        ]
    ]);

} catch (Exception $e) {
    http_response_code($e->getCode() >= 400 ? $e->getCode() : 500);
    echo json_encode([
        'success' => false,
        'message' => $e->getMessage(),
        'error_code' => $e->getCode()
    ]);
}