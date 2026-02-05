package api

import (
	"encoding/json"
	"errors"
	"log"
	"net/http"
	"net/mail"
	"strings"
	"unicode"
	"unicode/utf8"

	"real-time-forum/db"
)

func isEnglishLettersOnly(value string) bool {
	if value == "" {
		return false
	}
	for _, r := range value {
		if (r < 'A' || r > 'Z') && (r < 'a' || r > 'z') {
			return false
		}
	}
	return true
}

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

	// 1) Nickname must be English letters only, length 1..15.
	if !isEnglishLettersOnly(input.Nickname) {
		http.Error(w, "Nickname must contain English letters only", http.StatusBadRequest)
		return
	}
	nickLen := utf8.RuneCountInString(input.Nickname)
	if nickLen < 1 || nickLen > 15 {
		http.Error(w, "Nickname must be 1 to 15 characters long", http.StatusBadRequest)
		return
	}

	// 2) Email format.
	if _, err := mail.ParseAddress(input.Email); err != nil {
		http.Error(w, "Invalid email format", http.StatusBadRequest)
		return
	}

	// 3) Password length >= 8, <= 128, and no control characters.
	if utf8.RuneCountInString(input.Password) < 8 {
		http.Error(w, "Password must be at least 8 characters", http.StatusBadRequest)
		return
	}
	if utf8.RuneCountInString(input.Password) > 128 {
		http.Error(w, "Password must be 128 characters or less", http.StatusBadRequest)
		return
	}
	if strings.IndexFunc(input.Password, unicode.IsControl) >= 0 {
		http.Error(w, "Password contains invalid control characters", http.StatusBadRequest)
		return
	}

	// 4) Age 1..99.
	if input.Age < 1 || input.Age > 99 {
		http.Error(w, "Age must be between 1 and 99", http.StatusBadRequest)
		return
	}

	// 5) Gender whitelist.
	switch input.Gender {
	case "male", "female":
		// ok
	default:
		http.Error(w, "Invalid gender", http.StatusBadRequest)
		return
	}

	// 6) First/Last name English letters only, max length 30.
	if input.FirstName == "" || input.LastName == "" {
		http.Error(w, "First name and last name are required", http.StatusBadRequest)
		return
	}
	if utf8.RuneCountInString(input.FirstName) > 30 || utf8.RuneCountInString(input.LastName) > 30 {
		http.Error(w, "First name and last name must be 30 letters or less", http.StatusBadRequest)
		return
	}
	if !isEnglishLettersOnly(input.FirstName) {
		http.Error(w, "First name must contain English letters only", http.StatusBadRequest)
		return
	}
	if !isEnglishLettersOnly(input.LastName) {
		http.Error(w, "Last name must contain English letters only", http.StatusBadRequest)
		return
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
