<?php
require 'config.php';
session_start();

header('Content-Type: application/json');
header('Cache-Control: no-cache, must-revalidate');

try {
    if (empty($_SESSION['user_id'])) {
        throw new Exception('Not authenticated', 401);
    }

    $conn = getDBConnection();
    
    // Get last update timestamp from client
    $lastUpdate = $_GET['last_update'] ?? '1970-01-01 00:00:00';
    
    $stmt = $conn->prepare("
        SELECT r.id, r.name, u.username as creator 
        FROM rooms r
        JOIN users u ON r.creator_id = u.id
        WHERE (r.is_public = 1 OR EXISTS (
            SELECT 1 FROM room_members rm 
            WHERE rm.room_id = r.id AND rm.user_id = ?
        ))
        AND r.last_updated > ?
        ORDER BY r.last_updated DESC
    ");
    $stmt->bind_param("is", $_SESSION['user_id'], $lastUpdate);
    $stmt->execute();
    
    $result = $stmt->get_result();
    $rooms = [];
    
    while ($row = $result->fetch_assoc()) {
        $rooms[] = $row;
    }

    echo json_encode([
        'success' => true,
        'rooms' => $rooms,
        'server_time' => date('Y-m-d H:i:s')
    ]);

} catch (Exception $e) {
    http_response_code($e->getCode() >= 400 ? $e->getCode() : 500);
    echo json_encode([
        'success' => false,
        'message' => $e->getMessage()
    ]);
}