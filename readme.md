# Real-Time Forum

A modern, real-time forum application built with Go, JavaScript, WebSockets, and SQLite. This project features user authentication, post creation, commenting, and real-time private messaging.

## 🚀 Features

### User Authentication
- **Registration System**
  - Nickname
  - Age
  - Gender
  - First Name
  - Last Name
  - Email
  - Password (securely hashed with bcrypt)
- **Login**
  - Login with nickname or email
  - Session management with cookies
  - Logout functionality from any page

### Posts & Comments
- Create posts with categories
- Add comments to posts
- Feed display for browsing posts
- Click-to-expand comment sections

### Real-Time Private Messaging
- **Online/Offline Status**
  - Live user presence tracking
  - Organized by last message sent (Discord-style)
  - Alphabetical ordering for new users
  - Always-visible chat sidebar

- **Chat Features**
  - Real-time message delivery via WebSockets
  - Message history with pagination (10 messages per load)
  - Scroll-up to load more messages (throttled/debounced)
  - Message metadata:
    - Timestamp
    - Sender username

## 🛠 Technology Stack

### Backend
- **Language**: Go
- **Database**: SQLite
- **WebSockets**: Gorilla WebSocket
- **Authentication**: bcrypt for password hashing
- **UUID Generation**: gofrs/uuid or google/uuid

### Frontend
- **HTML5** - Single Page Application (SPA)
- **CSS3** - Custom styling
- **JavaScript** - Vanilla JS (no frameworks)
- **WebSockets** - Real-time communication

## 📋 Prerequisites

- Go 1.16 or higher
- SQLite3
- Modern web browser with WebSocket support

## 🔧 Installation

1. **Clone the repository**
   ```bash
   git clone https://learn.reboot01.com/git/ahhusain/real-time-forum
   cd real-time-forum
   ```

2. **Install Go dependencies**
   ```bash
   go mod download
   ```

3. **Set up the database**
   ```bash
   # The SQLite database will be created automatically on first run
   # Or manually initialize it with your schema
   ```

4. **Run the application**
   ```bash
   go run .
   ```

5. **Access the forum**
   ```
   Open your browser and navigate to http://localhost:8080
   ```

## 📦 Allowed Packages

- All standard Go packages
- `github.com/gorilla/websocket`
- `github.com/mattn/go-sqlite3`
- `golang.org/x/crypto/bcrypt`
- `github.com/gofrs/uuid` or `github.com/google/uuid`

**No frontend frameworks** (React, Angular, Vue, etc.) are allowed.

## 🏗 Project Structure

```
real-time-forum/
├── main.go                 # Application entry point
├── handlers/              # HTTP and WebSocket handlers
├── models/                # Data models and database logic
├── static/
│   ├── css/              # Stylesheets
│   ├── js/               # JavaScript files
│   └── index.html        # Single HTML file (SPA)
├── database/             # Database initialization and queries
├── websocket/            # WebSocket connection management
└── README.md
```

## 💡 Key Concepts Learned

- **Web Fundamentals**
  - HTML5 structure
  - HTTP protocol
  - Sessions and cookies
  - CSS styling
  - DOM manipulation

- **Go Programming**
  - Goroutines for concurrent operations
  - Channels for communication
  - WebSocket implementation
  - Database operations

- **Real-Time Communication**
  - Go WebSockets (server-side)
  - JavaScript WebSockets (client-side)
  - Event-driven architecture

- **Database Management**
  - SQL language
  - SQLite operations
  - Data persistence

- **Frontend Optimization**
  - Throttling and debouncing
  - Single Page Application architecture
  - Event handling

## 🎯 Usage

### Registration
1. Navigate to the registration page
2. Fill in all required fields
3. Submit to create your account

### Login
1. Enter your nickname/email and password
2. Click login to access the forum

### Creating Posts
1. Navigate to the create post section
2. Enter title, content, and select categories
3. Submit to publish

### Private Messaging
1. Check the online users sidebar
2. Click on a user to open the chat
3. Type your message and send
4. Scroll up to load previous messages

## 🔒 Security Features

- Password hashing with bcrypt
- Session-based authentication
- SQL injection prevention
- XSS protection

## 🤝 Contributing

1. Fork the repository
2. Create a feature branch (`git checkout -b feature/AmazingFeature`)
3. Commit your changes (`git commit -m 'Add some AmazingFeature'`)
4. Push to the branch (`git push origin feature/AmazingFeature`)
5. Open a Pull Request

## 📝 License

This project is part of the Reboot01 curriculum.

## 🐛 Issues

Found a bug or have a suggestion? [Submit an issue](https://learn.reboot01.com/git/ahhusain/real-time-forum/issues) or propose a change!

## 👥 Authors

- Your Name - [@ahhusain](https://learn.reboot01.com/git/ahhusain)
- [@abalhamed](https://learn.reboot01.com/git/abalhamed)

## 🙏 Acknowledgments

- Reboot01 for the project specifications
- The Go community for excellent documentation
- Contributors and reviewers

---

**Note**: This is a single-page application. All page transitions are handled via JavaScript without page reloads.
