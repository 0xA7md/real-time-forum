package api

import (
	"encoding/json"
	"errors"
	"log"
	"net/http"
	"strings"
	"unicode"
	"unicode/utf8"

	"real-time-forum/db"
)

func Register(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		http.Error(w, "Method not allowed", http.StatusMethodNotAllowed)
		return
	}

	type RegisterInput struct {
		Nickname  string `json:"nickname"`
		Email     string `json:"email"`
		Password  string `json:"password"`
		Age       int    `json:"age"`
		Gender    string `json:"gender"`
		FirstName string `json:"firstName"`
		LastName  string `json:"lastName"`
		// Some clients send snake_case.
		FirstNameSnake string `json:"first_name"`
		LastNameSnake  string `json:"last_name"`
	}

	var input RegisterInput
	if err := json.NewDecoder(r.Body).Decode(&input); err != nil {
		log.Println("JSON decode error:", err)
		http.Error(w, "Bad request", http.StatusBadRequest)
		return
	}

	// Normalize/trims.
	input.Nickname = strings.TrimSpace(input.Nickname)
	input.Email = strings.TrimSpace(input.Email)
	input.Gender = strings.ToLower(strings.TrimSpace(input.Gender))
	if input.FirstName == "" {
		input.FirstName = strings.TrimSpace(input.FirstNameSnake)
	} else {
		input.FirstName = strings.TrimSpace(input.FirstName)
	}
	if input.LastName == "" {
		input.LastName = strings.TrimSpace(input.LastNameSnake)
	} else {
		input.LastName = strings.TrimSpace(input.LastName)
	}

	// Required basic fields
	if input.Nickname == "" || input.Email == "" || input.Password == "" {
		http.Error(w, "nickname, email, and password are required", http.StatusBadRequest)
		return
	}

	// 1) No spaces/whitespace in password.
	if strings.IndexFunc(input.Password, unicode.IsSpace) >= 0 {
		http.Error(w, "Password must not contain spaces", http.StatusBadRequest)
		return
	}
	// 2) Password length >= 8.
	if utf8.RuneCountInString(input.Password) < 8 {
		http.Error(w, "Password must be at least 8 characters", http.StatusBadRequest)
		return
	}
	// 3) Age 1..110.
	if input.Age < 1 || input.Age > 110 {
		http.Error(w, "Age must be between 1 and 110", http.StatusBadRequest)
		return
	}
	// 7) Gender whitelist.
	switch input.Gender {
	case "male", "female", "other":
		// ok
	default:
		http.Error(w, "Invalid gender", http.StatusBadRequest)
		return
	}
	// 6) First/Last name letters only, max length 30.
	if input.FirstName == "" || input.LastName == "" {
		http.Error(w, "First name and last name are required", http.StatusBadRequest)
		return
	}
	if utf8.RuneCountInString(input.FirstName) > 30 || utf8.RuneCountInString(input.LastName) > 30 {
		http.Error(w, "First name and last name must be 30 letters or less", http.StatusBadRequest)
		return
	}
	for _, r := range input.FirstName {
		if !unicode.IsLetter(r) {
			http.Error(w, "First name must contain letters only", http.StatusBadRequest)
			return
		}
	}
	for _, r := range input.LastName {
		if !unicode.IsLetter(r) {
			http.Error(w, "Last name must contain letters only", http.StatusBadRequest)
			return
		}
	}

	// 4) Duplicate username check.
	existsNick, err := db.NicknameExists(input.Nickname)
	if err != nil {
		log.Println("nickname exists check error:", err)
		http.Error(w, "Server error", http.StatusInternalServerError)
		return
	}
	if existsNick {
		http.Error(w, "Username already exists", http.StatusBadRequest)
		return
	}

	// 5) Duplicate email check.
	existsEmail, err := db.EmailExists(input.Email)
	if err != nil {
		log.Println("email exists check error:", err)
		http.Error(w, "Server error", http.StatusInternalServerError)
		return
	}
	if existsEmail {
		http.Error(w, "Email already exists", http.StatusBadRequest)
		return
	}

	err = db.AddUser(
		input.Nickname,
		input.Email,
		input.Password,
		input.Age,
		input.Gender,
		input.FirstName,
		input.LastName,
	)

	if err != nil {
		if errors.Is(err, db.ErrNicknameExists) {
			http.Error(w, "Username already exists", http.StatusBadRequest)
			return
		}
		if errors.Is(err, db.ErrEmailExists) {
			http.Error(w, "Email already exists", http.StatusBadRequest)
			return
		}
		http.Error(w, "User exists", http.StatusBadRequest)
		return
	}

	w.WriteHeader(http.StatusCreated)
}
