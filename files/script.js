// Global state object
const state = {
    loggedIn: false,
    currentUser: null,
    currentUserId: null,
    isSuperRoot: false,
    currentRoomId: null
};

// Matrix background effect
const canvas = document.getElementById('matrix');
const ctx = canvas.getContext('2d');

canvas.width = window.innerWidth;
canvas.height = window.innerHeight;

const chars = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz!@#$%^&*()_+-=[]{}|;:,.<>?/";
const charArray = chars.split('');
const fontSize = 14;
const columns = canvas.width / fontSize;
const drops = [];

for(let i = 0; i < columns; i++) {
    drops[i] = Math.floor(Math.random() * canvas.height / fontSize);
}

// Global variables
let currentRoomId = null;
let lastMessageId = 0;

// Function to join a room
async function joinRoom(roomId) {
    try {
        const response = await fetch('join_room.php', {
            method: 'POST',
            headers: {'Content-Type': 'application/json'},
            credentials: 'include',
            body: JSON.stringify({ room_id: roomId })
        });
        
        const data = await response.json();
        if (data.success) {
            currentRoomId = roomId;
            lastMessageId = 0;
            loadRoomMessages();
            startMessagePolling();
        }
    } catch (error) {
        addOutput(`Error joining room: ${error.message}`, 'error');
    }
}

// Load initial messages
async function loadRoomMessages() {
    if (!currentRoomId) return;
    
    try {
        const response = await fetch(`get_messages.php?room_id=${currentRoomId}&last_id=${lastMessageId}`, {
            credentials: 'include'
        });
        const data = await response.json();
        
        if (data.success && data.messages.length) {
            data.messages.forEach(msg => {
                displayMessage(msg);
                lastMessageId = Math.max(lastMessageId, msg.id);
            });
        }
    } catch (error) {
        console.error('Error loading messages:', error);
    }
}

// Display message in UI
function displayMessage(msg) {
    const output = document.getElementById('room-output');
    if (!output) return;
    
    // Create message container
    const container = document.createElement('div');
    container.className = 'message-container';
    
    // Determine user class
    let userClass = 'user-normal';
    if (msg.username === 'sj') userClass = 'user-super-root';
    else if (msg.username === state.currentUser) userClass = 'user-root';
    
    // Add username with appropriate class
    const usernameSpan = document.createElement('span');
    usernameSpan.className = `username ${userClass}`;
    usernameSpan.textContent = `${msg.username}:`;
    
    // Add message text
    const textSpan = document.createElement('span');
    textSpan.className = 'message-text';
    textSpan.textContent = msg.message;
    
    // Add elements to container
    container.appendChild(usernameSpan);
    container.appendChild(textSpan);
    
    output.appendChild(container);
    output.scrollTop = output.scrollHeight;
}

// Send message
async function sendMessage(message) {
    if (!currentRoomId || !message.trim()) return;
    
    try {
        const response = await fetch('save_message.php', {
            method: 'POST',
            headers: {'Content-Type': 'application/json'},
            credentials: 'include',
            body: JSON.stringify({ 
                room_id: currentRoomId, 
                message: message 
            })
        });
        
        const data = await response.json();
        if (data.success) {
            displayMessage(data.message);
            lastMessageId = Math.max(lastMessageId, data.message.id);
        }
    } catch (error) {
        addOutput(`Error sending message: ${error.message}`, 'error');
    }
}

// Polling variables
let pollInterval = null;
let pollBackoff = 1000; // Start with 1 second interval
const maxPollBackoff = 5000; // Max 5 seconds when idle

// Optimized polling function
function startPolling() {
    if (pollInterval) clearInterval(pollInterval);
    
    const poll = async () => {
        try {
            const response = await fetch(`get_messages.php?room_id=${currentRoomId}&last_id=${lastMessageId}&_=${Date.now()}`, {
                credentials: 'include'
            });
            const data = await response.json();
            
            if (data.success) {
                if (data.messages.length > 0) {
                    // Received messages - increase polling speed
                    pollBackoff = 1000;
                    data.messages.forEach(displayMessage);
                    lastMessageId = data.messages[data.messages.length - 1].id;
                } else {
                    // No messages - gradually increase interval up to max
                    pollBackoff = Math.min(pollBackoff + 500, maxPollBackoff);
                }
            }
        } catch (error) {
            console.error('Polling error:', error);
            pollBackoff = Math.min(pollBackoff + 1000, maxPollBackoff);
        }
        
        // Restart with new interval
        clearInterval(pollInterval);
        pollInterval = setInterval(poll, pollBackoff);
    };
    
    // Initial poll
    poll();
}

// Display message (without username)
function displayMessage(msg) {
    const output = document.getElementById('room-output');
    if (!output) return;
    
    const div = document.createElement('div');
    div.className = 'message-text';
    div.textContent = msg.message; // Only show message text
    
    // Highlight your own messages slightly
    if (msg.user_id === state.currentUserId) {
        div.style.opacity = '0.8';
    }
    
    output.appendChild(div);
    output.scrollTop = output.scrollHeight;
}

// Send message with optimistic UI update
async function sendMessage(message) {
    if (!currentRoomId || !message.trim()) return;
    
    // Optimistically add to UI
    const tempId = 'temp-' + Date.now();
    displayMessage({
        id: tempId,
        user_id: state.currentUserId,
        message: message
    });
    
    try {
        const response = await fetch('save_message.php', {
            method: 'POST',
            headers: {'Content-Type': 'application/json'},
            credentials: 'include',
            body: JSON.stringify({
                room_id: currentRoomId,
                message: message
            })
        });
        
        const data = await response.json();
        if (data.success) {
            // Replace temp message with actual from server
            const tempMsg = document.querySelector(`[data-id="${tempId}"]`);
            if (tempMsg) {
                tempMsg.remove();
            }
            lastMessageId = Math.max(lastMessageId, data.message.id);
        }
    } catch (error) {
        console.error('Error sending message:', error);
    }
}

// Join room function
async function joinRoom(roomId) {
    currentRoomId = roomId;
    lastMessageId = 0;
    document.getElementById('room-output').innerHTML = '';
    startPolling();
}

// Poll for new messages
function startMessagePolling() {
    setInterval(async () => {
        if (!currentRoomId) return;
        
        try {
            const response = await fetch(`get_messages.php?room_id=${currentRoomId}&last_id=${lastMessageId}`, {
                credentials: 'include'
            });
            const data = await response.json();
            
            if (data.success && data.messages.length) {
                data.messages.forEach(msg => {
                    displayMessage(msg);
                    lastMessageId = Math.max(lastMessageId, msg.id);
                });
            }
        } catch (error) {
            console.error('Polling error:', error);
        }
    }, 1000); // Poll every 2 seconds
}

// Update your room command handler
function processRoomCommand(cmd, room) {
    if (cmd === 'exit') {
        exitRoom();
    } else {
        sendMessage(cmd);
    }
}

function drawMatrix() {
    ctx.fillStyle = 'rgba(0, 10, 0, 0.05)';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    
    ctx.fillStyle = '#0f0';
    ctx.font = `${fontSize}px monospace`;
    
    for(let i = 0; i < drops.length; i++) {
        const text = charArray[Math.floor(Math.random() * charArray.length)];
        const x = i * fontSize;
        const y = drops[i] * fontSize;
        
        ctx.fillText(text, x, y);
        
        if(y > canvas.height && Math.random() > 0.975) {
            drops[i] = 0;
        }
        
        drops[i]++;
    }
}

setInterval(drawMatrix, 33);

// Terminal functionality
const output = document.getElementById('output');
const commandInput = document.getElementById('command-input');
const cursor = document.getElementById('cursor');
const dbStatusText = document.getElementById('db-status-text');
const logDownload = document.getElementById('log-download');

// Database simulation
function initDatabase() {
    // Create database if not exists
    if (!localStorage.getItem('askari_db')) {
        const db = {
            users: [
                { 
                    id: 1,
                    username: 'sj', 
                    password: 'superpass', 
                    email: 'sj@cybercommand.com',
                    phone: '1234567890',
                    is_super_root: true,
                    created_at: new Date().toISOString()
                }
            ],
            rooms: [
                {
                    id: 'X7G9K2',
                    name: 'Main Operations',
                    creator: 'sj',
                    is_public: true,
                    created_at: new Date().toISOString(),
                    members: ['sj'],
                    messages: []
                }
            ],
            sessions: [],
            logs: {}
        };
        localStorage.setItem('askari_db', JSON.stringify(db));
        dbStatusText.textContent = "Connected";
        dbStatusText.style.color = "#0f0";
    } else {
        dbStatusText.textContent = "Connected";
        dbStatusText.style.color = "#0f0";
    }
}

// Database functions
function getDatabase() {
    return JSON.parse(localStorage.getItem('askari_db'));
}

function updateDatabase(db) {
    localStorage.setItem('askari_db', JSON.stringify(db));
}

// Initialize terminal
function initTerminal() {
    initDatabase();
    
    output.innerHTML = '';
    addOutput('CYBER COMMAND - ASKARI PLATFORM', 'system');
    addOutput('Initializing system...', 'system');
    addOutput('Establishing secure connection to database...', 'system');
    addOutput('Database: 3s | User: 3s', 'system');
    addOutput('Connection successful', 'success');
    addOutput('System ready.', 'success');
    
    setTimeout(() => {
        if (!state.loggedIn) {
            addOutput('You are not logged in.', 'system');
            addOutput('Do you have an account? Type 1 for Login, Type 2 for Sign Up', 'system');
        }
    }, 1000);
}

// Add output to terminal
function addOutput(text, type = 'system') {
    const div = document.createElement('div');
    
    switch(type) {
        case 'system':
            div.className = 'system-msg';
            break;
        case 'user':
            div.className = 'user-msg';
            break;
        case 'error':
            div.className = 'error-msg';
            break;
        case 'success':
            div.className = 'success-msg';
            break;
        case 'warning':
            div.className = 'warning-msg';
            break;
        case 'root':
            div.className = 'root-user';
            break;
        case 'super-root':
            div.className = 'super-root';
            break;
    }
    
    // Process mentions
    const processedText = text.replace(/@(\w+)/g, '<span class="mention">@$1</span>');
    div.innerHTML = processedText;
    
    output.appendChild(div);
    output.scrollTop = output.scrollHeight;
}

// Process user commands
function processCommand(cmd) {
    if (!cmd) return;
    
    // Echo the command
    addOutput(`user@askari:~$ ${cmd}`, 'user');
    
    if (!state.loggedIn) {
        handleUnauthenticatedCommands(cmd);
    } else {
        if (state.currentRoom) {
            handleRoomCommands(cmd);
        } else {
            handleMainCommands(cmd);
        }
    }
}

// Handle commands when not logged in
function handleUnauthenticatedCommands(cmd) {
    if (cmd === '1') {
        showLoginForm();
    } else if (cmd === '2') {
        showSignupForm();
    } else {
        addOutput('Invalid command. Type 1 for Login or 2 for Sign Up', 'error');
    }
}

// Handle commands in main menu
function handleMainCommands(cmd) {
    if (cmd.startsWith('join ')) {
        const roomId = cmd.substring(5).trim().toUpperCase();
        joinRoom(roomId);
    } else if (cmd === 'create') {
        showCreateRoomForm();
    } else if (cmd === 'list') {
        listRooms();
    } else if (cmd === 'logout') {
        logout();
    } else if (cmd === 'help') {
        showHelp();
    } else {
        addOutput('Command not recognized. Type "help" for available commands.', 'error');
    }
}

// Handle commands in a room
function handleRoomCommands(cmd) {
    if (cmd === 'exit') {
        exitRoom();
    } else if (cmd === 'members') {
        listRoomMembers();
    } else if (cmd.startsWith('@')) {
        sendMessage(cmd);
    } else {
        sendMessage(cmd);
    }
}

// Show login form
function showLoginForm() {
    output.innerHTML += `
        <div class="gui-form">
            <h3 class="system-msg">LOGIN TO ASKARI PLATFORM</h3>
            <div class="form-group">
                <label for="login-id">Username / Email / Phone:</label>
                <input type="text" id="login-id" class="form-control">
            </div>
            <div class="form-group">
                <label for="login-password">Password:</label>
                <input type="password" id="login-password" class="form-control">
            </div>
            <div>
                <label>Session Duration:</label>
                <div class="session-options">
                    <div class="session-option" data-duration="1h">1 Hour</div>
                    <div class="session-option" data-duration="5h">5 Hours</div>
                    <div class="session-option" data-duration="24h">24 Hours</div>
                    <div class="session-option selected" data-duration="never">Don't Delete</div>
                </div>
            </div>
            <button class="btn" id="login-btn">Login</button>
        </div>
    `;
    
    // Add event listeners to session options
    document.querySelectorAll('.session-option').forEach(option => {
        option.addEventListener('click', function() {
            document.querySelectorAll('.session-option').forEach(opt => {
                opt.classList.remove('selected');
            });
            this.classList.add('selected');
            state.sessionDuration = this.dataset.duration;
        });
    });
    
    // Add event listener to login button
    document.getElementById('login-btn').addEventListener('click', function() {
        const identifier = document.getElementById('login-id').value;
        const password = document.getElementById('login-password').value;
        
        if (!identifier || !password) {
            addOutput('Both fields are required!', 'error');
            return;
        }
        
        loginUser(identifier, password);
    });
}

// Show signup form
function showSignupForm() {
    output.innerHTML += `
        <div class="gui-form">
            <h3 class="system-msg">CREATE ACCOUNT</h3>
            <div class="form-group">
                <label for="signup-username">Username:</label>
                <input type="text" id="signup-username" class="form-control">
            </div>
            <div class="form-group">
                <label for="signup-email">Email:</label>
                <input type="email" id="signup-email" class="form-control">
            </div>
            <div class="form-group">
                <label for="signup-password">Password:</label>
                <input type="password" id="signup-password" class="form-control">
            </div>
            <div class="form-group">
                <label for="signup-phone">Phone (optional):</label>
                <input type="text" id="signup-phone" class="form-control">
            </div>
            <button class="btn" id="signup-btn">Sign Up</button>
        </div>
    `;
    
    // Add event listener to signup button
    document.getElementById('signup-btn').addEventListener('click', function() {
        const username = document.getElementById('signup-username').value;
        const email = document.getElementById('signup-email').value;
        const password = document.getElementById('signup-password').value;
        const phone = document.getElementById('signup-phone').value;
        
        if (!username || !email || !password) {
            addOutput('Username, email and password are required!', 'error');
            return;
        }
        
        signupUser(username, email, password, phone);
    });
}

// Calculate session expiry
function calculateSessionExpiry() {
    switch(state.sessionDuration) {
        case '1h':
            return new Date(Date.now() + 3600000).toISOString();
        case '5h':
            return new Date(Date.now() + 18000000).toISOString();
        case '24h':
            return new Date(Date.now() + 86400000).toISOString();
        default: // never
            return new Date(Date.now() + 315360000000).toISOString(); // 10 years
    }
}

// Signup user function
function signupUser(username, email, password, phone) {
    // Show loading indicator
    addOutput('Creating account...', 'system');
    
    fetch('signup.php', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        credentials: 'include',
        body: JSON.stringify({ 
            username: username, 
            email: email, 
            password: password, 
            phone: phone || null 
        })
    })
    .then(response => response.json())
    .then(data => {
        if (data.success) {
            addOutput('Account created successfully!', 'success');
            addOutput('Logging you in...', 'system');
            
            // Auto login after signup
            loginUser(username, password);
        } else {
            addOutput(data.message, 'error');
        }
    })
    .catch(error => {
        addOutput('Signup failed: ' + error.message, 'error');
    });
}

// Enhanced session checker
async function checkSession() {
    try {
        const response = await fetch('check_session.php', {
            credentials: 'include'
        });
        
        if (!response.ok) throw new Error('Network error');
        
        const data = await response.json();
        if (data.logged_in) {
            state.loggedIn = true;
            state.currentUser = data.user.name;
            state.currentUserId = data.user.id;
            state.isSuperRoot = data.user.is_super_root;
            return true;
        }
    } catch (error) {
        console.error('Session check failed:', error);
    }
    return false;
}

// Login function
async function loginUser(identifier, password) {
    const output = document.getElementById('output');
    output.innerHTML = '';
    addOutput('Authenticating...', 'system');

    try {
        const response = await fetch('login.php', {
            method: 'POST',
            headers: {'Content-Type': 'application/json'},
            body: JSON.stringify({identifier, password}),
            credentials: 'include'
        });

        const data = await response.json();
        
        if (!data.success) {
            throw new Error(data.message || 'Login failed');
        }

        // Set state from successful login response
        state.loggedIn = true;
        state.currentUser = data.user.username;
        state.currentUserId = data.user.id;
        state.isSuperRoot = data.user.is_super_root;

        addOutput(`Welcome ${state.currentUser}!`, 'success');
        showMainMenu();
        startRoomPolling();
        
    } catch (error) {
        addOutput(`Login failed: ${error.message}`, 'error');
        showLoginForm();
    }
}

// Show main menu after login
function showMainMenu() {
    output.innerHTML = '';
    
    if (state.isSuperRoot) {
        addOutput(`Welcome to Askari Platform, <span class="super-root">SUPER ROOT ${state.currentUser}</span>`, 'success');
    } else {
        addOutput(`Welcome to Askari Platform, ${state.currentUser}`, 'success');
    }
    
    addOutput('Main Menu:', 'system');
    addOutput('- Type "join [ROOM ID]" to enter a room', 'system');
    addOutput('- Type "create" to create a new room', 'system');
    addOutput('- Type "list" to view public rooms', 'system');
    addOutput('- Type "logout" to exit your session', 'system');
    
    // Show database info
    showDatabaseInfo();
}

// Show database connection info
function showDatabaseInfo() {
    const db = getDatabase();
    output.innerHTML += `
        <div class="db-info">
            <h3>Database Connection Status</h3>
            <p>Database: <code>3s</code> connected successfully</p>
            <p>User: <code>3s</code></p>
            <p>Users: <code>${db.users.length}</code> registered</p>
            <p>Rooms: <code>${db.rooms.length}</code> active</p>
            <p>Super User: <code>sj</code> has root privileges</p>
        </div>
    `;
}

// List public rooms
function listRooms() {
    const db = getDatabase();
    const publicRooms = db.rooms.filter(room => room.is_public);
    
    if (publicRooms.length === 0) {
        addOutput('No public rooms available', 'system');
        return;
    }
    
    addOutput('Public Rooms:', 'system');
    
    let roomListHTML = '<div class="room-list">';
    publicRooms.forEach(room => {
        roomListHTML += `
            <div class="room-item" data-id="${room.id}">
                <strong>${room.name}</strong> (ID: ${room.id})<br>
                Created by: ${room.creator}
            </div>
        `;
    });
    roomListHTML += '</div>';
    
    output.innerHTML += roomListHTML;
    
    // Add event listeners to room items
    document.querySelectorAll('.room-item').forEach(item => {
        item.addEventListener('click', function() {
            const roomId = this.dataset.id;
            joinRoom(roomId);
        });
    });
}

// Show room creation form
function showCreateRoomForm() {
    output.innerHTML += `
        <div class="gui-form">
            <h3 class="system-msg">CREATE NEW ROOM</h3>
            <div class="form-group">
                <label for="room-name">Room Name:</label>
                <input type="text" id="room-name" class="form-control">
            </div>
            <div class="form-group">
                <label>
                    <input type="checkbox" id="room-public" checked>
                    Make room public
                </label>
            </div>
            <button class="btn" id="create-room-btn">Create Room</button>
        </div>
    `;
    
    // Add event listener to create button
    document.getElementById('create-room-btn').addEventListener('click', function() {
        const roomName = document.getElementById('room-name').value;
        const isPublic = document.getElementById('room-public').checked;
        
        if (!roomName) {
            addOutput('Room name is required!', 'error');
            return;
        }
        
        createRoom(roomName, isPublic);
    });
}

let lastRoomUpdate = '1970-01-01 00:00:00';
let roomPollInterval = null;

// Function to start polling for new rooms
function startRoomPolling() {
    if (roomPollInterval) clearInterval(roomPollInterval);
    
    const poll = async () => {
        try {
            const response = await fetch(`get_rooms.php?last_update=${encodeURIComponent(lastRoomUpdate)}`, {
                credentials: 'include'
            });
            
            const data = await response.json();
            
            if (data.success && data.rooms.length > 0) {
                lastRoomUpdate = data.server_time;
                data.rooms.forEach(room => {
                    if (!document.querySelector(`[data-room-id="${room.id}"]`)) {
                        addRoomToUI(room);
                    }
                });
            }
        } catch (error) {
            console.error('Room polling error:', error);
        }
    };
    
    // Immediate first poll
    poll();
    
    // Then poll every 3 seconds
    roomPollInterval = setInterval(poll, 3000);
}

// Function to add room to UI
function addRoomToUI(room) {
    const roomList = document.getElementById('room-list');
    if (!roomList) return;
    
    const roomElement = document.createElement('div');
    roomElement.className = 'room-item';
    roomElement.dataset.roomId = room.id;
    roomElement.innerHTML = `
        <strong>${room.name}</strong> (ID: ${room.id})<br>
        Created by: ${room.creator}
    `;
    
    roomElement.addEventListener('click', () => joinRoom(room.id));
    roomList.prepend(roomElement); // Add to top of list
}

// Create room function
async function createRoom(roomName, isPublic = true) {
    try {
        // Show loading state
        const createBtn = document.getElementById('create-room-btn');
        if (createBtn) {
            createBtn.disabled = true;
            createBtn.textContent = 'Creating...';
        }

        const response = await fetch('create_room.php', {
            method: 'POST',
            headers: {'Content-Type': 'application/json'},
            credentials: 'include',
            body: JSON.stringify({
                name: roomName,
                is_public: isPublic
            })
        });

        // Check if response is JSON
        const contentType = response.headers.get('content-type');
        if (!contentType || !contentType.includes('application/json')) {
            const text = await response.text();
            throw new Error(`Server returned: ${text.substring(0, 100)}`);
        }

        const data = await response.json();
        
        if (!response.ok || !data.success) {
            throw new Error(data.message || `Failed to create room (HTTP ${response.status})`);
        }

        // Add to UI immediately
        addRoomToUI(data.room);
        
        // Join the room automatically after a delay
        setTimeout(() => {
            joinRoom(data.room.id);
        }, 1000);
        
        return data.room;

    } catch (error) {
        console.error('Room creation error:', error);
        addOutput(`Error: ${error.message}`, 'error');
        return null;
    } finally {
        // Reset button state
        const createBtn = document.getElementById('create-room-btn');
        if (createBtn) {
            createBtn.disabled = false;
            createBtn.textContent = 'Create Room';
        }
    }
}

// Generate random room ID
function generateRoomId() {
    const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789qwertyuiopasdfghjklzxcvbnm,.;/!@#$%^&*()~';
    let id = '';
    for (let i = 0; i < 6; i++) {
        id += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    return id;
}

// Join a room
function joinRoom(roomId) {
    const db = getDatabase();
    const room = db.rooms.find(r => r.id === roomId);
    
    if (!room) {
        addOutput(`Room ${roomId} not found`, 'error');
        return;
    }
    
    state.currentRoom = roomId;
    
    // Add user to room members if not already there
    if (!room.members.includes(state.currentUser)) {
        room.members.push(state.currentUser);
        updateDatabase(db);
    }
    
    // Show room interface
    showRoomInterface(room);
}

// Show room interface
function showRoomInterface(room) {
    output.innerHTML = '';
    
    // Check user role
    const isCreator = room.creator === state.currentUser;
    const isSuperUser = state.currentUser === 'sj';
    const isRoot = isCreator || isSuperUser;
    
    output.innerHTML += `
        <div class="room-header">
            <h3 class="system-msg">ROOM: ${room.name} (${room.id})</h3>
            <div class="room-actions">
                ${isRoot ? 
                    `<button class="btn" id="close-room-btn">${room.is_public ? 'Make Private' : 'Make Public'}</button>
                     <button class="btn" id="delete-room-btn">Delete Room</button>` : 
                     ''}
                <button class="btn" id="exit-room-btn">Exit</button>
            </div>
        </div>
        <div class="output" id="room-output"></div>
        <div class="command-line">
            <span class="prompt">${isSuperUser ? 'root' : (isCreator ? 'root' : '3s')}@${state.currentUser}:~$</span>
            <input type="text" class="command-input" id="room-command-input" autofocus>
            <span class="cursor blink" id="room-cursor"></span>
        </div>
    `;
    
    // Add previous messages
    if (room.messages && room.messages.length > 0) {
        room.messages.forEach(msg => {
            addRoomOutput(msg.text, msg.type);
        });
    }
    
    // Add welcome message
    if (isSuperUser) {
        addRoomOutput(`SUPER ROOT ${state.currentUser} joined the room`, 'super-root');
    } else if (isCreator) {
        addRoomOutput(`ROOT user ${state.currentUser} joined the room`, 'root');
    } else {
        addRoomOutput(`${state.currentUser} joined the room`, 'system');
    }
    addRoomOutput('Type your message or "exit" to leave the room', 'system');
    
    // Add event listeners to room actions
    if (isRoot) {
        document.getElementById('close-room-btn').addEventListener('click', function() {
            const db = getDatabase();
            const roomIndex = db.rooms.findIndex(r => r.id === room.id);
            if (roomIndex !== -1) {
                db.rooms[roomIndex].is_public = !db.rooms[roomIndex].is_public;
                updateDatabase(db);
                addRoomOutput(`Room is now ${db.rooms[roomIndex].is_public ? 'public' : 'private'}`, 'system');
            }
        });
        
        document.getElementById('delete-room-btn').addEventListener('click', function() {
            if (confirm('Are you sure you want to delete this room?')) {
                const db = getDatabase();
                const roomIndex = db.rooms.findIndex(r => r.id === room.id);
                if (roomIndex !== -1) {
                    db.rooms.splice(roomIndex, 1);
                    updateDatabase(db);
                }
                state.currentRoom = null;
                addOutput('Room deleted. Returning to main menu...', 'system');
                setTimeout(showMainMenu, 1000);
            }
        });
    }
    
    document.getElementById('exit-room-btn').addEventListener('click', exitRoom);
    
    // Set up room command input
    const roomCommandInput = document.getElementById('room-command-input');
    roomCommandInput.addEventListener('keydown', function(e) {
        if (e.key === 'Enter') {
            const cmd = roomCommandInput.value.trim();
            roomCommandInput.value = '';
            if (cmd) {
                processRoomCommand(cmd, room);
            }
        }
    });
    roomCommandInput.focus();
}

// Process room commands
function processRoomCommand(cmd, room) {
    const db = getDatabase();
    const roomIndex = db.rooms.findIndex(r => r.id === room.id);
    
    if (roomIndex === -1) return;
    
    // Determine user role for display
    const isCreator = room.creator === state.currentUser;
    const isSuperUser = state.currentUser === 'sj';
    const userType = isSuperUser ? 'super-root' : (isCreator ? 'root' : 'user');
    
    // Save message to room history
    if (!db.rooms[roomIndex].messages) {
        db.rooms[roomIndex].messages = [];
    }
    
    db.rooms[roomIndex].messages.push({
        user: state.currentUser,
        text: cmd,
        type: userType
    });
    updateDatabase(db);
    
    // Display message
    addRoomOutput(`${state.currentUser}: ${cmd}`, userType);
    
    // Save to user log
    saveToLog(cmd);
    
    // Special commands
    if (cmd === 'exit') {
        exitRoom();
    } else if (cmd === 'members') {
        listRoomMembers(room);
    }
}

// Add output to room
function addRoomOutput(text, type = 'system') {
    const roomOutput = document.getElementById('room-output');
    const div = document.createElement('div');
    
    switch(type) {
        case 'system':
            div.className = 'system-msg';
            break;
        case 'user':
            div.className = 'user-msg';
            break;
        case 'root':
            div.className = 'root-user';
            break;
        case 'super-root':
            div.className = 'super-root';
            break;
    }
    
    // Process mentions
    const processedText = text.replace(/@(\w+)/g, '<span class="mention">@$1</span>');
    div.innerHTML = processedText;
    
    roomOutput.appendChild(div);
    roomOutput.scrollTop = roomOutput.scrollHeight;
}

// List room members
function listRoomMembers(room) {
    if (!room || !room.members) return;
    
    addRoomOutput('Room Members:', 'system');
    room.members.forEach(member => {
        if (member === 'sj') {
            addRoomOutput(`- ${member} (SUPER ROOT)`, 'super-root');
        } else if (member === room.creator) {
            addRoomOutput(`- ${member} (ROOT)`, 'root');
        } else {
            addRoomOutput(`- ${member}`, 'system');
        }
    });
}

// Exit current room
function exitRoom() {
    state.currentRoom = null;
    addOutput('Left the room. Returning to main menu...', 'system');
    showMainMenu();
}

// Save message to log
function saveToLog(message) {
    const db = getDatabase();
    if (!db.logs) {
        db.logs = {};
    }
    
    if (!db.logs[state.currentUser]) {
        db.logs[state.currentUser] = [];
    }
    
    const timestamp = new Date().toISOString();
    const logEntry = {
        timestamp,
        message,
        room: state.currentRoom || 'global'
    };
    
    db.logs[state.currentUser].push(logEntry);
    updateDatabase(db);
}

// Generate log file
function generateLogFile() {
    const db = getDatabase();
    if (!state.currentUser || !db.logs || !db.logs[state.currentUser]) {
        alert('No logs available for current user');
        return;
    }
    
    let logContent = `Cyber Command - Askari Platform\nUser: ${state.currentUser}\n\n`;
    
    db.logs[state.currentUser].forEach(log => {
        logContent += `[${log.timestamp}] [Room: ${log.room}] ${log.message}\n`;
    });
    
    const blob = new Blob([logContent], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    
    return url;
}

// Logout user
async function logout() {
    try {
        const response = await fetch('logout.php', {
            credentials: 'include'
        });
        const data = await response.json();
        
        if (data.success) {
            // Reset application state
            state.loggedIn = false;
            state.currentUser = null;
            state.isSuperRoot = false;
            currentRoomId = null;
            
            // Clear any intervals
            if (messagePollInterval) {
                clearInterval(messagePollInterval);
                messagePollInterval = null;
            }
            
            // Reinitialize terminal
            initTerminal();
        }
    } catch (error) {
        console.error('Logout failed:', error);
        addOutput('Logout failed. Please try again.', 'error');
    }
}

// Show help
function showHelp() {
    if (state.currentRoom) {
        addRoomOutput('Available Commands:', 'system');
        addRoomOutput('- Type any message to send to the room', 'system');
        addRoomOutput('- @username - Mention a user', 'system');
        addRoomOutput('- members - List room members', 'system');
        addRoomOutput('- exit - Leave the room', 'system');
    } else {
        addOutput('Available Commands:', 'system');
        addOutput('- join [ROOM ID] - Enter a room', 'system');
        addOutput('- create - Create a new room', 'system');
        addOutput('- list - View public rooms', 'system');
        addOutput('- logout - End your session', 'system');
    }
}

// Initialize the application
document.addEventListener('DOMContentLoaded', async () => {
    try {
        const response = await fetch('check_session.php', {
            credentials: 'include'
        });
        const data = await response.json();
        
        if (data.logged_in) {
            // User is logged in
            state.loggedIn = true;
            state.currentUser = data.user.name;
            state.currentUserId = data.user.id;
            state.isSuperRoot = data.user.is_super_root;
            showMainMenu();
            startRoomPolling();
        } else {
            // Show login form
            initTerminal();
        }
    } catch (error) {
        console.error('Session check failed:', error);
        initTerminal();
    }
    
    // Set up command input
    commandInput.addEventListener('keydown', function(e) {
        if (e.key === 'Enter') {
            const cmd = commandInput.value.trim();
            commandInput.value = '';
            if (cmd) {
                processCommand(cmd);
            }
        }
    });
    
    // Focus the input field
    commandInput.focus();
    
    // Set up log download
    logDownload.addEventListener('click', async function(e) {
        e.preventDefault();
        
        try {
            const sessionValid = await checkSession();
            if (!sessionValid) {
                alert('You must be logged in to download logs');
                return;
            }
            
            const logUrl = generateLogFile();
            if (logUrl) {
                const a = document.createElement('a');
                a.href = logUrl;
                a.download = `askari_logs_${state.currentUser}.txt`;
                document.body.appendChild(a);
                a.click();
                document.body.removeChild(a);
            }
        } catch (error) {
            console.error('Log download failed:', error);
            alert('Failed to download logs');
        }
    });
});