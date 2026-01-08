package db

import (
	"database/sql"
	"log"

	_ "github.com/mattn/go-sqlite3"
)

var DB *sql.DB

func InitDB() {
	var err error
	DB, err = sql.Open("sqlite3", "./forum.db")
	if err != nil {
		log.Println("Failed to open database:", err)
		return
	} else {
		log.Println("Database opened successfully")
	}

	if err = DB.Ping(); err != nil {
		log.Println("Failed to connect to database:", err)
		return
	} else {
		log.Println("Database connection successful")
	}

	createTables()
}
func createTables() {
	query := `
	CREATE TABLE IF NOT EXISTS users (
		User_ID INTEGER PRIMARY KEY AUTOINCREMENT,
		nickname TEXT UNIQUE,
		email TEXT UNIQUE,
		password TEXT,
		age INTEGER,
		gender TEXT,
		first_name TEXT,
		last_name TEXT
	);
	CREATE TABLE IF NOT EXISTS sessions (
	Session_ID INTEGER PRIMARY KEY AUTOINCREMENT,
	Valid BOOLEAN,
	User_ID INTEGER NOT NULL,
	Session_Token TEXT NOT NULL UNIQUE,
	Created_At DATETIME DEFAULT CURRENT_TIMESTAMP,
	Expires_At DATETIME,
	FOREIGN KEY (User_ID) REFERENCES users(User_ID)
);

	`
	_, err := DB.Exec(query)
	if err != nil {
		log.Println("Error creating users table:", err)
	} else {
		log.Println("Users table created or already exists")
	}
}