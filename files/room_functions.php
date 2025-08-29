<?php
require_once 'config.php';

header('Content-Type: application/json');

$data = json_decode(file_get_contents('php://input'), true);
$action = $data['action'] ?? '';

$conn = getDBConnection();

switch ($action) {
    case 'create_room':
        $name = $data['name'];
        $creator = $data['creator'];
        $is_public = $data['is_public'] ? 1 : 0;
        
        // Generate unique room ID
        $room_id = generateRoomId($conn);
        
        $stmt = $conn->prepare("INSERT INTO rooms (id, name, creator, is_public) 
                               VALUES (?, ?, ?, ?)");
        $stmt->bind_param("sssi", $room_id, $name, $creator, $is_public);
        
        if ($stmt->execute()) {
            // Add creator to room members
            $stmt2 = $conn->prepare("INSERT INTO room_members (room_id, username) 
                                    VALUES (?, ?)");
            $stmt2->bind_param("ss", $room_id, $creator);
            $stmt2->execute();
            
            echo json_encode([
                'success' => true, 
                'room_id' => $room_id,
                'message' => 'Room created successfully'
            ]);
        } else {
            echo json_encode(['success' => false, 'message' => 'Error creating room']);
        }
        break;
        
    case 'join_room':
        $room_id = $data['room_id'];
        $username = $data['username'];
        
        // Check if room exists
        $stmt = $conn->prepare("SELECT * FROM rooms WHERE id = ?");
        $stmt->bind_param("s", $room_id);
        $stmt->execute();
        $result = $stmt->get_result();
        
        if ($result->num_rows === 0) {
            echo json_encode(['success' => false, 'message' => 'Room not found']);
            break;
        }
        
        // Add user to room
        $stmt = $conn->prepare("INSERT IGNORE INTO room_members (room_id, username) 
                               VALUES (?, ?)");
        $stmt->bind_param("ss", $room_id, $username);
        
        if ($stmt->execute()) {
            echo json_encode(['success' => true, 'message' => 'Joined room successfully']);
        } else {
            echo json_encode(['success' => false, 'message' => 'Error joining room']);
        }
        break;
        
    case 'list_rooms':
        $stmt = $conn->prepare("SELECT id, name, creator FROM rooms WHERE is_public = 1");
        $stmt->execute();
        $result = $stmt->get_result();
        $rooms = [];
        
        while ($row = $result->fetch_assoc()) {
            $rooms[] = $row;
        }
        
        echo json_encode(['success' => true, 'rooms' => $rooms]);
        break;
        
    default:
        echo json_encode(['success' => false, 'message' => 'Invalid action']);
}

$conn->close();

function generateRoomId($conn) {
    $chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
    $id = '';
    
    do {
        $id = '';
        for ($i = 0; $i < 6; $i++) {
            $id .= $chars[rand(0, strlen($chars) - 1];
        }
        
        // Check if ID exists
        $stmt = $conn->prepare("SELECT id FROM rooms WHERE id = ?");
        $stmt->bind_param("s", $id);
        $stmt->execute();
        $result = $stmt->get_result();
    } while ($result->num_rows > 0);
    
    return $id;
}
?>