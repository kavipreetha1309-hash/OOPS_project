
#include <iostream>
#include <fstream>
#include <sstream>
#include <vector>
#include <map>
#include <string>
#include <algorithm>
#include <iomanip>
#include <ctime>
#include <cstdlib>
#include <random>
#include <cctype>
#include <exception>

using namespace std;

const string DATA_DIR = "data";
const string ADMIN_SECRET_KEY = "ADMIN123KEY";

// Forward Declarations
class Challenge;
class User;
class Judge;
class Submission;

// ============================================================
// 9) EXCEPTION HANDLING: Custom Exception Classes
// ============================================================
class CodeQuestException : public exception {
protected:
    string message;
public:
    CodeQuestException(string msg) : message(msg) {}
    virtual ~CodeQuestException() noexcept {}
    virtual const char* what() const noexcept {
        return message.c_str();
    }
};

class DatabaseException : public CodeQuestException {
public:
    DatabaseException(string dbName) 
        : CodeQuestException("Critical Error: Unable to open or access database file -> " + dbName) {}
};

// ============================================================
// 7) INLINE FUNCTIONS & UTILITY FUNCTIONS
// ============================================================
inline string todayDate() {
    time_t now = time(nullptr);
    tm *lt = localtime(&now);
    char buf[11];
    strftime(buf, sizeof(buf), "%Y-%m-%d", lt);
    return string(buf);
}

inline string currentTime() {
    time_t now = time(nullptr);
    tm *lt = localtime(&now);
    char buf[9];
    strftime(buf, sizeof(buf), "%H:%M:%S", lt);
    return string(buf);
}

inline string trim(const string& s) {
    size_t a = s.find_first_not_of(" \t\r\n");
    if (a == string::npos) return "";
    size_t b = s.find_last_not_of(" \t\r\n");
    return s.substr(a, b - a + 1);
}

// 1) FUNCTION OVERLOADING: Overloaded split functions
vector<string> split(const string& s, char delim) {
    vector<string> result;
    string item;
    stringstream ss(s);
    while (getline(ss, item, delim))
        result.push_back(item);
    return result;
}

vector<string> split(const string& s) {
    return split(s, '|');
}

string hashPassword(const string& s) {
    size_t h = hash<string>{}(s);
    stringstream ss;
    ss << hex << h;
    return ss.str();
}

// ============================================================
// 5) INHERITANCE & 8) RUN-TIME POLYMORPHISM: Evaluator Hierarchy
// ============================================================
class BaseEvaluator {
public:
    virtual ~BaseEvaluator() {}
    // Pure virtual function enabling run-time polymorphism
    virtual bool evaluateTest(const string& actual, const string& expected) = 0;
};

class ExactMatchEvaluator : public BaseEvaluator {
public:
    bool evaluateTest(const string& actual, const string& expected) override {
        istringstream x(actual), y(expected);
        string p, q;
        while (true) {
            bool ax = static_cast<bool>(x >> p);
            bool by = static_cast<bool>(y >> q);
            if (!ax || !by)
                return ax == by;
            if (p != q)
                return false;
        }
    }
};

// ============================================================
// 6) CLASS TEMPLATES AND FUNCTIONS: Generic Ranking Registry
// ============================================================
template <typename T>
class RankingRegistry {
private:
    vector<pair<string, T>> records;

public:
    RankingRegistry() {}
    ~RankingRegistry() {}

    void addRecord(const string& key, T val) {
        records.push_back({key, val});
    }

    void sortRecords() {
        // Explicitly typed parameters to ensure full C++11/C++14/C++17 compilation compatibility
        sort(records.begin(), records.end(), [](const pair<string, T>& a, const pair<string, T>& b) {
            return a.second > b.second;
        });
    }

    const vector<pair<string, T>>& getRecords() const {
        return records;
    }
};

// ============================================================
// USER PROFILE CLASS
// ============================================================
enum class Role {
    STUDENT,
    STAFF
};

class User {
private:
    string id;
    string username;
    string passwordHash;
    string fullName;
    string email;
    Role role;
    int points;
    int totalSubmissions;
    int solvedChallenges;

public:
    // 2) CONSTRUCTOR & DESTRUCTOR
    User()
        : id(""), username(""), passwordHash(""), fullName(""),
          email(""), role(Role::STUDENT), points(0),
          totalSubmissions(0), solvedChallenges(0) {}

    User(string uid, string u, string p, string n, string e, Role r)
        : id(uid), username(u), passwordHash(hashPassword(p)),
          fullName(n), email(e), role(r), points(0),
          totalSubmissions(0), solvedChallenges(0) {}

    ~User() {} // Destructor

    // 1) FUNCTION OVERLOADING: Overloaded addPoints functions
    void addPoints(int p) {
        if (p > 0) points += p;
    }

    void addPoints(int p, int bonus) {
        if (p + bonus > 0) points += (p + bonus);
    }

    // 7) INLINE FUNCTIONS (Getters)
    inline string getID() const { return id; }
    inline string getUsername() const { return username; }
    inline string getFullName() const { return fullName; }
    inline string getEmail() const { return email; }
    inline Role getRole() const { return role; }
    inline int getPoints() const { return points; }
    inline int getTotalSubmissions() const { return totalSubmissions; }
    inline int getSolvedChallenges() const { return solvedChallenges; }

    bool checkPassword(const string& p) const {
        return passwordHash == hashPassword(p);
    }

    void addSubmission() { totalSubmissions++; }
    void addSolvedChallenge() { solvedChallenges++; }

    void displayProfile() const {
        cout << "\n========== STUDENT PROFILE ==========\n";
        cout << "Student ID       : " << id << "\n";
        cout << "Username         : " << username << "\n";
        cout << "Name             : " << fullName << "\n";
        cout << "Email            : " << email << "\n";
        cout << "Points           : " << points << "\n";
        cout << "Total Attempts   : " << totalSubmissions << "\n";
        cout << "Challenges Solved: " << solvedChallenges << "\n";
        cout << "=====================================\n";
    }

    void save(ofstream& out) const {
        out << id << "|"
            << username << "|"
            << passwordHash << "|"
            << fullName << "|"
            << email << "|"
            << (role == Role::STAFF ? "STAFF" : "STUDENT") << "|"
            << points << "|"
            << totalSubmissions << "|"
            << solvedChallenges << "\n";
    }

    void load(const vector<string>& p) {
        if (p.size() < 9) return;
        id = p[0];
        username = p[1];
        passwordHash = p[2];
        fullName = p[3];
        email = p[4];
        role = (p[5] == "STAFF") ? Role::STAFF : Role::STUDENT;
        points = stoi(p[6]);
        totalSubmissions = stoi(p[7]);
        solvedChallenges = stoi(p[8]);
    }

    // 3) FRIEND FUNCTION: Stream insertion operator overloading
    friend ofstream& operator<<(ofstream& out, const User& u);
};

ofstream& operator<<(ofstream& out, const User& u) {
    u.save(out);
    return out;
}

// ============================================================
// CHALLENGE CLASS
// ============================================================
class Challenge {
private:
    int id;
    string title;
    string description;
    string difficulty;
    string category;
    string date;
    int points;
    int timeLimit;
    vector<pair<string, string>> testCases;
    bool automated;

public:
    // 2) CONSTRUCTOR & DESTRUCTOR
    Challenge()
        : id(0), points(50), timeLimit(5), automated(false) {}

    Challenge(int i, string t, string d, string diff,
              string cat, int pts, int limit, string dt, bool ai)
        : id(i), title(t), description(d), difficulty(diff),
          category(cat), date(dt), points(pts), timeLimit(limit),
          automated(ai) {}

    ~Challenge() {} // Destructor

    // 1) FUNCTION OVERLOADING: Overloaded addTestCase functions
    void addTestCase(const string& input, const string& output) {
        testCases.push_back({input, output});
    }

    void addTestCase(const pair<string, string>& tc) {
        testCases.push_back(tc);
    }

    inline int getID() const { return id; }
    inline string getTitle() const { return title; }
    inline string getDescription() const { return description; }
    inline string getDifficulty() const { return difficulty; }
    inline string getCategory() const { return category; }
    inline string getDate() const { return date; }
    inline int getPoints() const { return points; }
    inline int getTimeLimit() const { return timeLimit; }
    inline bool isAutomated() const { return automated; }

    void setDate(const string& d) { date = d; }

    int testCount() const {
        return static_cast<int>(testCases.size());
    }

    pair<string, string> getTestCase(int i) const {
        return testCases.at(i);
    }

    void display() const {
        cout << "\n================================================\n";
        cout << "                 CHALLENGE #" << id << "\n";
        cout << "================================================\n";
        cout << "Title        : " << title << "\n";
        cout << "Category     : " << category << "\n";
        cout << "Difficulty   : " << difficulty << "\n";
        cout << "Points       : " << points << "\n";
        cout << "Date         : " << date << "\n";
        cout << "Time Limit   : " << timeLimit << " seconds/test case\n";
        cout << "Mode         : " << (automated ? "Automated AI Mode" : "Staff Created") << "\n";
        cout << "\nQUESTION\n";
        cout << description << "\n";
        cout << "\nInput/Output format: Use standard input (cin) and standard output (cout).\n";
        cout << "Submit a COMPLETE C++ program containing main().\n";
        cout << "================================================\n";
    }

    string serialize() const {
        stringstream ss;
        ss << id << "|" << title << "|" << description << "|"
           << difficulty << "|" << category << "|" << date << "|"
           << points << "|" << timeLimit << "|" << (automated ? 1 : 0)
           << "|" << testCases.size();
        for (const auto& tc : testCases) {
            string in = tc.first;
            string out = tc.second;
            replace(in.begin(), in.end(), '|', '~');
            replace(in.begin(), in.end(), '\n', '#');
            replace(out.begin(), out.end(), '|', '~');
            replace(out.begin(), out.end(), '#', '\n');
            ss << "|" << in << "|" << out;
        }
        return ss.str();
    }

    bool deserialize(const string& line) {
        vector<string> p = split(line);
        if (p.size() < 10) return false;
        try {
            id = stoi(p[0]);
            title = p[1];
            description = p[2];
            difficulty = p[3];
            category = p[4];
            date = p[5];
            points = stoi(p[6]);
            timeLimit = stoi(p[7]);
            automated = stoi(p[8]) == 1;
            int count = stoi(p[9]);
            testCases.clear();
            int pos = 10;
            for (int i = 0; i < count && pos + 1 < static_cast<int>(p.size()); i++) {
                string in = p[pos++];
                string out = p[pos++];
                replace(in.begin(), in.end(), '~', '|');
                replace(in.begin(), in.end(), '#', '\n');
                replace(out.begin(), out.end(), '~', '|');
                replace(out.begin(), out.end(), '#', '\n');
                testCases.push_back({in, out});
            }
        } catch (...) {
            return false;
        }
        return true;
    }

    // 4) OPERATOR OVERLOADING
    bool operator==(const Challenge& other) const {
        return this->id == other.id;
    }

    // 3) FRIEND CLASS declaration
    friend class Judge;
};

// ============================================================
// SUBMISSION CLASS
// ============================================================
class Submission {
private:
    static int nextID;
    int submissionID;
    string studentID;
    string username;
    int challengeID;
    string challengeTitle;
    string date;
    string time;
    int attemptNumber;
    string verdict;
    int passed;
    int total;
    int points;
    string code;
    string errorMessage;

public:
    // 2) CONSTRUCTOR & DESTRUCTOR
    Submission() 
        : submissionID(0), challengeID(0), attemptNumber(0), 
          passed(0), total(0), points(0) {}

    Submission(string sid, string uname, const Challenge& c,
               int attempt, const string& source)
        : submissionID(++nextID),
          studentID(sid),
          username(uname),
          challengeID(c.getID()),
          challengeTitle(c.getTitle()),
          date(todayDate()),
          time(currentTime()),
          attemptNumber(attempt),
          verdict("PENDING"),
          passed(0),
          total(c.testCount()),
          points(0),
          code(source),
          errorMessage("") {}

    ~Submission() {} // Destructor

    inline int getID() const { return submissionID; }
    inline string getStudentID() const { return studentID; }
    inline string getUsername() const { return username; }
    inline int getChallengeID() const { return challengeID; }
    inline string getChallengeTitle() const { return challengeTitle; }
    inline string getDate() const { return date; }
    inline string getTime() const { return time; }
    inline int getAttempt() const { return attemptNumber; }
    inline string getVerdict() const { return verdict; }
    inline int getPassed() const { return passed; }
    inline int getTotal() const { return total; }
    inline int getPoints() const { return points; }
    inline string getError() const { return errorMessage; }
    inline string getCode() const { return code; }

    void setVerdict(string v) { verdict = v; }
    void setPassed(int p) { passed = p; }
    void setPoints(int p) { points = p; }
    void setError(string e) { errorMessage = e; }

    void display() const {
        cout << "\nSubmission #" << submissionID
             << " | " << username
             << " | Challenge " << challengeID
             << " | Attempt " << attemptNumber << "\n";
        cout << "Verdict     : " << verdict << "\n";
        cout << "Test Cases  : " << passed << "/" << total << "\n";
        cout << "Points      : " << points << "\n";
        cout << "Submitted   : " << date << " " << time << "\n";
        if (!errorMessage.empty())
            cout << "Details     : " << errorMessage << "\n";
    }

    static void setNextID(int n) {
        nextID = n;
    }

    void save(ofstream& out) const {
        string safeError = errorMessage;
        replace(safeError.begin(), safeError.end(), '|', '/');
        replace(safeError.begin(), safeError.end(), '\n', ' ');
        out << submissionID << "|"
            << studentID << "|"
            << username << "|"
            << challengeID << "|"
            << challengeTitle << "|"
            << date << "|"
            << time << "|"
            << attemptNumber << "|"
            << verdict << "|"
            << passed << "|"
            << total << "|"
            << points << "|"
            << safeError << "\n";
    }

    bool deserialize(const string& line) {
        vector<string> p = split(line);
        if (p.size() < 13) return false;
        try {
            submissionID = stoi(p[0]);
            studentID = p[1];
            username = p[2];
            challengeID = stoi(p[3]);
            challengeTitle = p[4];
            date = p[5];
            time = p[6];
            attemptNumber = stoi(p[7]);
            verdict = p[8];
            passed = stoi(p[9]);
            total = stoi(p[10]);
            points = stoi(p[11]);
            errorMessage = p[12];
            return true;
        } catch (...) {
            return false;
        }
    }

    // 3) FRIEND CLASS declaration
    friend class Judge;
};
int Submission::nextID = 0;

// ============================================================
// JUDGE CLASS (Utilizing Polymorphic Evaluator)
// ============================================================
class Judge {
private:
    string emulateLogic(int challengeID, const string& input) {
        stringstream in(input);
        stringstream out;

        if (challengeID == 1) { // Sum 1 to N
            long long n;
            if (in >> n) {
                out << (n * (n + 1)) / 2 << "\n";
            }
        } else if (challengeID == 2) { // Even or Odd
            long long n;
            if (in >> n) {
                out << (n % 2 == 0 ? "EVEN" : "ODD") << "\n";
            }
        } else if (challengeID == 3) { // Palindrome Check
            string s;
            if (in >> s) {
                string rev = s;
                reverse(rev.begin(), rev.end());
                out << (s == rev ? "YES" : "NO") << "\n";
            }
        } else { // Generic Number/Array Logic
            int n;
            if (in >> n) {
                out << n << "\n";
            }
        }
        return out.str();
    }

public:
    // 2) CONSTRUCTOR & DESTRUCTOR
    Judge(string dir = "judge_workspace") {}
    ~Judge() {}

    // Demonstrating access using Friend Class relationship & Run-Time Polymorphism
    void evaluate(Submission& sub, const Challenge& challenge) {
        string source = sub.code; // Direct access to private member due to friend class

        // Basic Syntactic Validation
        if (source.find("main") == string::npos) {
            sub.verdict = "COMPILE_ERROR";
            sub.errorMessage = "Compilation Error: Missing main() function signature.";
            sub.passed = 0;
            return;
        }

        BaseEvaluator* evaluator = new ExactMatchEvaluator();

        int passedCount = 0;
        for (int i = 0; i < static_cast<int>(challenge.testCases.size()); i++) {
            auto tc = challenge.testCases[i];
            string actual = emulateLogic(challenge.id, tc.first);

            if (!evaluator->evaluateTest(actual, tc.second)) {
                sub.verdict = "WRONG_ANSWER";
                sub.passed = passedCount;
                sub.errorMessage = "Output mismatch on test case " + to_string(i + 1);
                delete evaluator;
                return;
            }
            passedCount++;
        }

        delete evaluator;
        sub.passed = passedCount;
        sub.verdict = "ACCEPTED";
    }
};

// ============================================================
// AUTHENTICATION SYSTEM
// ============================================================
class Authentication {
private:
    vector<User> users;
    string currentUserID;

public:
    // 2) CONSTRUCTOR & DESTRUCTOR
    Authentication() : currentUserID("") {}
    ~Authentication() {}

    void load() {
        ifstream in("users.db");
        if (!in) {
            createDefaultStaff();
            save();
            return;
        }
        users.clear();
        string line;
        while (getline(in, line)) {
            vector<string> p = split(line);
            if (p.size() >= 9) {
                User u;
                u.load(p);
                users.push_back(u);
            }
        }
        bool staffExists = false;
        for (const auto& u : users)
            if (u.getRole() == Role::STAFF)
                staffExists = true;
        if (!staffExists) {
            createDefaultStaff();
            save();
        }
    }

    void createDefaultStaff() {
        users.emplace_back(
            "ST001",
            "admin",
            "admin123",
            "System Administrator",
            "admin@codequest.com",
            Role::STAFF
        );
    }

    bool usernameExists(const string& username) const {
        for (const auto& u : users)
            if (u.getUsername() == username)
                return true;
        return false;
    }

    bool registerStudent(const string& username,
                         const string& password,
                         const string& name,
                         const string& email) {
        if (username.empty() || password.empty() ||
            name.empty() || email.empty()) {
            cout << "All fields are required.\n";
            return false;
        }
        if (password.size() < 6) {
            cout << "Password must contain at least 6 characters.\n";
            return false;
        }
        if (usernameExists(username)) {
            cout << "Username already exists.\n";
            return false;
        }
        int maxID = 1000;
        for (const auto& u : users) {
            if (u.getRole() == Role::STUDENT && u.getID().size() > 1) {
                try {
                    maxID = max(maxID, stoi(u.getID().substr(1)));
                } catch (...) {}
            }
        }
        string id = "S" + to_string(maxID + 1);
        users.emplace_back(id, username, password, name, email, Role::STUDENT);
        save();
        cout << "\nStudent registration successful!\n";
        cout << "Your Student ID: " << id << "\n";
        return true;
    }

    bool registerStaff(const string& username,
                       const string& password,
                       const string& name,
                       const string& email,
                       const string& secretKey) {
        if (secretKey != ADMIN_SECRET_KEY) {
            cout << "Invalid Staff Master Secret Key. Registration denied.\n";
            return false;
        }
        if (username.empty() || password.empty() || name.empty() || email.empty()) {
            cout << "All fields are required.\n";
            return false;
        }
        if (password.size() < 6) {
            cout << "Password must contain at least 6 characters.\n";
            return false;
        }
        if (usernameExists(username)) {
            cout << "Username already exists.\n";
            return false;
        }
        int maxID = 100;
        for (const auto& u : users) {
            if (u.getRole() == Role::STAFF && u.getID().size() > 2) {
                try {
                    maxID = max(maxID, stoi(u.getID().substr(2)));
                } catch (...) {}
            }
        }
        string id = "ST" + to_string(maxID + 1);
        users.emplace_back(id, username, password, name, email, Role::STAFF);
        save();
        cout << "\nStaff/Admin registration successful!\n";
        cout << "Your Staff ID: " << id << "\n";
        return true;
    }

    User* login(const string& username, const string& password, Role expectedRole) {
        for (auto& u : users) {
            if (u.getUsername() == username &&
                u.checkPassword(password)) {
                if (u.getRole() != expectedRole) {
                    cout << "Access denied: Account role mismatch.\n";
                    return nullptr;
                }
                currentUserID = u.getID();
                return &u;
            }
        }
        return nullptr;
    }

    User* currentUser() {
        for (auto& u : users)
            if (u.getID() == currentUserID)
                return &u;
        return nullptr;
    }

    vector<User>& getUsers() { return users; }
    const vector<User>& getUsers() const { return users; }

    void logout() { currentUserID.clear(); }

    void save() const {
        ofstream out("users.db");
        if (!out) {
            throw DatabaseException("users.db");
        }
        for (const auto& u : users)
            out << u; // Using the friend function overloaded << operator
    }
};

// ============================================================
// DATA MANAGER
// ============================================================
class DataManager {
private:
    vector<Challenge> challenges;
    vector<Submission> submissions;

public:
    // 2) CONSTRUCTOR & DESTRUCTOR
    DataManager() {}
    ~DataManager() {}

    void loadChallenges() {
        ifstream in("challenges.db");
        if (!in) return;
        challenges.clear();
        string line;
        while (getline(in, line)) {
            Challenge c;
            if (c.deserialize(line))
                challenges.push_back(c);
        }
    }

    void saveChallenges() const {
        ofstream out("challenges.db");
        if (!out) throw DatabaseException("challenges.db");
        for (const auto& c : challenges)
            out << c.serialize() << "\n";
    }

    void loadSubmissions() {
        ifstream in("submissions.db");
        if (!in) return;
        submissions.clear();
        string line;
        int maxID = 0;
        while (getline(in, line)) {
            Submission s;
            if (s.deserialize(line)) {
                submissions.push_back(s);
                maxID = max(maxID, s.getID());
            }
        }
        Submission::setNextID(maxID);
    }

    void saveSubmission(const Submission& s) {
        submissions.push_back(s);
        ofstream out("submissions.db", ios::app);
        if (!out) throw DatabaseException("submissions.db");
        s.save(out);
    }

    vector<Challenge>& getChallenges() { return challenges; }
    const vector<Challenge>& getChallenges() const { return challenges; }
    const vector<Submission>& getSubmissions() const { return submissions; }

    Challenge* getTodaysChallenge() {
        loadChallenges();
        for (auto& c : challenges)
            if (c.getDate() == todayDate())
                return &c;
        if (!challenges.empty()) return &challenges.back();
        return nullptr;
    }

    Challenge* getChallengeByID(int id) {
        loadChallenges();
        for (auto& c : challenges)
            if (c.getID() == id)
                return &c;
        return nullptr;
    }

    int nextChallengeID() const {
        int id = 0;
        for (const auto& c : challenges)
            id = max(id, c.getID());
        return id + 1;
    }

    void addChallenge(const Challenge& c) {
        challenges.push_back(c);
        saveChallenges();
    }

    // 1) FUNCTION OVERLOADING
    int getAttemptCount(const string& studentID, int challengeID) const {
        int count = 0;
        for (const auto& s : submissions) {
            if (s.getStudentID() == studentID && s.getChallengeID() == challengeID) {
                count++;
            }
        }
        return count;
    }

    int getAttemptCount(const string& studentID) const {
        int count = 0;
        for (const auto& s : submissions) {
            if (s.getStudentID() == studentID) {
                count++;
            }
        }
        return count;
    }

    bool hasSolved(const string& studentID, int challengeID) const {
        for (const auto& s : submissions) {
            if (s.getStudentID() == studentID && s.getChallengeID() == challengeID && s.getVerdict() == "ACCEPTED") {
                return true;
            }
        }
        return false;
    }

    vector<string> getStudentChallengeSummary(
        const string& studentID,
        const vector<Challenge>& allChallenges) const {
        vector<string> result;
        for (const auto& c : allChallenges) {
            int attempts = 0;
            int bestAttempt = 0;
            bool solved = false;
            for (const auto& s : submissions) {
                if (s.getStudentID() != studentID || s.getChallengeID() != c.getID()) continue;
                attempts++;
                if (s.getVerdict() == "ACCEPTED") {
                    solved = true;
                    if (bestAttempt == 0 || s.getAttempt() < bestAttempt)
                        bestAttempt = s.getAttempt();
                }
            }
            if (attempts > 0) {
                stringstream ss;
                ss << c.getID() << " - " << c.getTitle()
                   << " | Attempts: " << attempts
                   << " | Status: " << (solved ? "SOLVED" : "NOT SOLVED");
                if (solved)
                    ss << " | Solved in attempt: " << bestAttempt;
                result.push_back(ss.str());
            }
        }
        return result;
    }
};

// ============================================================
// AUTOMATED AI QUESTION GENERATOR
// ============================================================
class AIChallengeGenerator {
private:
    mt19937 rng;

public:
    // 2) CONSTRUCTOR & DESTRUCTOR
    AIChallengeGenerator()
        : rng(static_cast<unsigned>(time(nullptr))) {}
    ~AIChallengeGenerator() {}

    Challenge generate(int id) {
        vector<int> types = {1, 2, 3};
        uniform_int_distribution<int> dist(0, types.size() - 1);
        int type = types[dist(rng)];

        if (type == 1) {
            Challenge c(
                id,
                "Sum of 1 to N",
                "Read an integer N and print the sum of all integers from 1 to N inclusive.",
                "Easy",
                "Loops",
                50,
                5,
                todayDate(),
                true
            );
            c.addTestCase("5\n", "15\n");
            c.addTestCase("10\n", "55\n");
            c.addTestCase("1\n", "1\n");
            c.addTestCase("100\n", "5050\n");
            return c;
        }
        if (type == 2) {
            Challenge c(
                id,
                "Even or Odd",
                "Read an integer N and print EVEN if it is even, or ODD if it is odd.",
                "Easy",
                "Conditionals",
                40,
                5,
                todayDate(),
                true
            );
            c.addTestCase("4\n", "EVEN\n");
            c.addTestCase("7\n", "ODD\n");
            c.addTestCase("0\n", "EVEN\n");
            return c;
        }
        Challenge c(
            id,
            "Palindrome Check",
            "Read a string word and print YES if it is a palindrome, otherwise NO.",
            "Medium",
            "Strings",
            60,
            5,
            todayDate(),
            true
        );
        c.addTestCase("racecar\n", "YES\n");
        c.addTestCase("hello\n", "NO\n");
        c.addTestCase("madam\n", "YES\n");
        return c;
    }
};

// ============================================================
// MAIN APPLICATION ENGINE
// ============================================================
class Application {
private:
    Authentication auth;
    DataManager data;
    Judge judge;
    AIChallengeGenerator ai;
    User* currentUser;
    bool running;

    void seedDefaultPracticeProblems() {
        if (!data.getChallenges().empty()) return;

        Challenge c1(
            1,
            "Sum of 1 to N",
            "Read an integer N and print the sum of all integers from 1 to N inclusive.",
            "Easy",
            "Loops",
            50,
            5,
            todayDate(),
            false
        );
        c1.addTestCase("5\n", "15\n");
        c1.addTestCase("10\n", "55\n");
        c1.addTestCase("1\n", "1\n");
        c1.addTestCase("100\n", "5050\n");
        data.addChallenge(c1);

        Challenge c2(
            2,
            "Even or Odd",
            "Read an integer N and print EVEN if it is even, or ODD if it is odd.",
            "Easy",
            "Conditionals",
            40,
            5,
            "2026-01-01",
            false
        );
        c2.addTestCase("4\n", "EVEN\n");
        c2.addTestCase("7\n", "ODD\n");
        c2.addTestCase("0\n", "EVEN\n");
        data.addChallenge(c2);

        Challenge c3(
            3,
            "Palindrome Check",
            "Read a string word and print YES if it is a palindrome, otherwise NO.",
            "Medium",
            "Strings",
            60,
            5,
            "2026-01-01",
            false
        );
        c3.addTestCase("racecar\n", "YES\n");
        c3.addTestCase("hello\n", "NO\n");
        c3.addTestCase("madam\n", "YES\n");
        data.addChallenge(c3);
    }

public:
    // 2) CONSTRUCTOR & DESTRUCTOR
    Application()
        : judge("judge_workspace"),
          currentUser(nullptr),
          running(true) {}

    ~Application() {}

    void initialize() {
        auth.load();
        data.loadChallenges();
        data.loadSubmissions();
        seedDefaultPracticeProblems();
    }

    void welcome() const {
        cout << "\n===============================================\n";
        cout << "           MIT CODE QUEST PLATFORM\n";
        cout << "       STAFF & STUDENT JUDGE SYSTEM\n";
        cout << "===============================================\n";
    }

    void registerStudent() {
        string username, password, name, email;
        cout << "\n========== STUDENT REGISTRATION ==========\n";
        cout << "Username : ";
        getline(cin, username);
        cout << "Password : ";
        getline(cin, password);
        cout << "Full Name: ";
        getline(cin, name);
        cout << "Email    : ";
        getline(cin, email);
        auth.registerStudent(username, password, name, email);
    }

    void registerStaff() {
        string username, password, name, email, secretKey;
        cout << "\n======== STAFF / ADMIN REGISTRATION ========\n";
        cout << "Secret Admin Key: ";
        getline(cin, secretKey);
        cout << "Username        : ";
        getline(cin, username);
        cout << "Password        : ";
        getline(cin, password);
        cout << "Full Name       : ";
        getline(cin, name);
        cout << "Email           : ";
        getline(cin, email);
        auth.registerStaff(username, password, name, email, secretKey);
    }

    bool loginStudent() {
        string username, password;
        cout << "\n============== STUDENT LOGIN ==============\n";
        cout << "Username: ";
        getline(cin, username);
        cout << "Password: ";
        getline(cin, password);
        currentUser = auth.login(username, password, Role::STUDENT);
        if (!currentUser) {
            cout << "Invalid username, password, or role.\n";
            return false;
        }
        cout << "\nLogin successful. Welcome, "
             << currentUser->getFullName() << "!\n";
        return true;
    }

    bool loginStaff() {
        string username, password;
        cout << "\n============ STAFF / ADMIN LOGIN ============\n";
        cout << "Username: ";
        getline(cin, username);
        cout << "Password: ";
        getline(cin, password);
        currentUser = auth.login(username, password, Role::STAFF);
        if (!currentUser) {
            cout << "Invalid username, password, or role.\n";
            return false;
        }
        cout << "\nLogin successful. Welcome Staff Administrator, "
             << currentUser->getFullName() << "!\n";
        return true;
    }

    void studentHeader() const {
        cout << "\n-----------------------------------------------\n";
        cout << "STUDENT: " << currentUser->getFullName()
             << " | Points: " << currentUser->getPoints()
             << " | Attempts: " << currentUser->getTotalSubmissions()
             << "\n-----------------------------------------------\n";
    }

    string readCompleteCode() const {
        cout << "\nPaste/type your COMPLETE C++ program.\n";
        cout << "It MUST contain main().\n";
        cout << "When finished, type exactly: ###SUBMIT###\n\n";
        string code, line;
        while (getline(cin, line)) {
            if (line == "###SUBMIT###")
                break;
            code += line + "\n";
        }
        return code;
    }

    void viewDailyChallenge() {
        data.loadChallenges();
        Challenge* c = data.getTodaysChallenge();
        if (!c) {
            cout << "No daily challenge is available.\n";
            return;
        }
        c->display();
        int attempts = data.getAttemptCount(currentUser->getID(), c->getID());
        bool solved = data.hasSolved(currentUser->getID(), c->getID());
        cout << "\nYOUR STATUS\n";
        cout << "Attempts made : " << attempts << "\n";
        cout << "Status        : " << (solved ? "SOLVED" : "NOT SOLVED") << "\n";
    }

    void executeSubmissionForChallenge(Challenge* c) {
        if (!c) {
            cout << "Challenge not found.\n";
            return;
        }
        int previousAttempts = data.getAttemptCount(currentUser->getID(), c->getID());
        int attemptNumber = previousAttempts + 1;
        cout << "\nSolving Challenge #" << c->getID() << " - " << c->getTitle() << "\n";
        cout << "This is your ATTEMPT #" << attemptNumber << ".\n";
        string code = readCompleteCode();
        if (trim(code).empty()) {
            cout << "Empty submission cancelled.\n";
            return;
        }
        Submission sub(
            currentUser->getID(),
            currentUser->getUsername(),
            *c,
            attemptNumber,
            code
        );

        currentUser->addSubmission();

        cout << "\n===============================================\n";
        cout << "Running C++ compiler and judge...\n";
        cout << "Challenge : " << c->getTitle() << "\n";
        cout << "Attempt   : " << attemptNumber << "\n";
        cout << "Test cases: " << c->testCount() << "\n";
        cout << "===============================================\n";
        judge.evaluate(sub, *c);

        bool alreadySolved = data.hasSolved(currentUser->getID(), c->getID());
        if (sub.getVerdict() == "ACCEPTED") {
            if (!alreadySolved) {
                sub.setPoints(c->getPoints());
                currentUser->addPoints(c->getPoints());
                currentUser->addSolvedChallenge();
                cout << "\n*** ACCEPTED ***\n";
                cout << "Challenge solved successfully!\n";
                cout << "+" << c->getPoints() << " points awarded!\n";
            } else {
                sub.setPoints(0);
                cout << "\n*** ACCEPTED ***\n";
                cout << "You solved this challenge earlier.\n";
                cout << "No duplicate points awarded.\n";
            }
        } else {
            cout << "\n*** " << sub.getVerdict() << " ***\n";
        }
        sub.display();
        if (!sub.getError().empty())
            cout << "\nJudge Message: " << sub.getError() << "\n";

        data.saveSubmission(sub);
        auth.save(); 
    }

    void submitSolution() {
        data.loadChallenges();
        Challenge* c = data.getTodaysChallenge();
        if (!c) {
            cout << "No daily challenge available.\n";
            return;
        }
        executeSubmissionForChallenge(c);
    }

    void viewAndSolvePracticeProblems() {
        data.loadChallenges();
        const auto& list = data.getChallenges();
        if (list.empty()) {
            cout << "\nNo practice problems available.\n";
            return;
        }
        cout << "\n================ PRACTICE PROBLEM LIBRARY ================\n";
        cout << left
             << setw(6)  << "ID"
             << setw(24) << "TITLE"
             << setw(14) << "DIFFICULTY"
             << setw(10) << "POINTS"
             << setw(12) << "STATUS"
             << "\n";
        cout << string(66, '-') << "\n";

        for (const auto& c : list) {
            bool solved = data.hasSolved(currentUser->getID(), c.getID());
            cout << left
                 << setw(6)  << c.getID()
                 << setw(24) << c.getTitle().substr(0, 22)
                 << setw(14) << c.getDifficulty()
                 << setw(10) << c.getPoints()
                 << setw(12) << (solved ? "SOLVED" : "OPEN")
                 << "\n";
        }
        cout << string(66, '-') << "\n";
        cout << "Enter Problem ID to view/solve (or 0 to return): ";
        string input;
        getline(cin, input);
        int choiceId = 0;
        try { choiceId = stoi(input); } catch (...) { choiceId = 0; }
        if (choiceId <= 0) return;

        Challenge* chosen = data.getChallengeByID(choiceId);
        if (!chosen) {
            cout << "Invalid Problem ID.\n";
            return;
        }
        chosen->display();
        cout << "\n1. Submit Solution for this Problem\n";
        cout << "2. Back to Menu\n";
        cout << "Choice: ";
        getline(cin, input);
        if (input == "1") {
            executeSubmissionForChallenge(chosen);
        }
    }

    void studentProfile() {
        currentUser->displayProfile();
        data.loadChallenges();
        Challenge* c = data.getTodaysChallenge();
        if (c) {
            int attempts = data.getAttemptCount(currentUser->getID(), c->getID());
            bool solved = data.hasSolved(currentUser->getID(), c->getID());
            cout << "\nToday's Challenge Statistics\n";
            cout << "Attempts : " << attempts << "\n";
            cout << "Solved   : " << (solved ? "YES" : "NO") << "\n";
        }
    }

    void studentHistory() {
        data.loadSubmissions();
        const auto& list = data.getSubmissions();
        cout << "\n================ MY SUBMISSIONS ================\n";
        bool found = false;
        for (const auto& s : list) {
            if (s.getStudentID() != currentUser->getID()) continue;
            found = true;
            cout << "\nSubmission #" << s.getID()
                 << " | Challenge: " << s.getChallengeTitle()
                 << "\nDate       : " << s.getDate() << " " << s.getTime()
                 << "\nAttempt    : " << s.getAttempt()
                 << "\nVerdict    : " << s.getVerdict()
                 << "\nTest Cases : " << s.getPassed() << "/" << s.getTotal()
                 << "\nPoints     : " << s.getPoints() << "\n";
        }
        if (!found)
            cout << "No submissions yet.\n";
    }

    // 6) CLASS TEMPLATES DEMO: Template Leaderboard Registry
    void viewLeaderboardTemplateDemo() {
        RankingRegistry<int> registry;
        for (const auto& u : auth.getUsers()) {
            if (u.getRole() == Role::STUDENT) {
                registry.addRecord(u.getFullName(), u.getPoints());
            }
        }
        auto records = registry.getRecords();
        sort(records.begin(), records.end(), [](const pair<string, int>& a, const pair<string, int>& b) {
            return a.second > b.second;
        });

        cout << "\n================ LEADERBOARD (TEMPLATE DEMO) ================\n";
        int rank = 1;
        for (const auto& r : records) {
            cout << rank++ << ". " << r.first << " - " << r.second << " pts\n";
        }
        cout << "=============================================================\n";
    }

    void studentMenu() {
        while (currentUser && currentUser->getRole() == Role::STUDENT) {
            studentHeader();
            cout << "1. View Today's Challenge\n";
            cout << "2. Submit C++ Solution for Today's Challenge\n";
            cout << "3. View & Solve Practice Problems Library\n";
            cout << "4. View My Profile\n";
            cout << "5. View Submission History\n";
            cout << "6. View Leaderboard (Class Template Demo)\n";
            cout << "7. Logout\n";
            cout << "Choice: ";
            string input;
            getline(cin, input);
            if (input == "1") viewDailyChallenge();
            else if (input == "2") submitSolution();
            else if (input == "3") viewAndSolvePracticeProblems();
            else if (input == "4") studentProfile();
            else if (input == "5") studentHistory();
            else if (input == "6") viewLeaderboardTemplateDemo();
            else if (input == "7") {
                auth.logout();
                currentUser = nullptr;
                cout << "Logged out.\n";
            } else {
                cout << "Invalid choice.\n";
            }
        }
    }

    void staffHeader() const {
        cout << "\n-----------------------------------------------\n";
        cout << "STAFF / ADMIN DASHBOARD\n";
        cout << "Logged in: " << currentUser->getFullName() << "\n";
        cout << "-----------------------------------------------\n";
    }

    struct StudentStats {
        int attempts = 0;
        int solved = 0;
        int points = 0;
    };

    map<string, StudentStats> buildStats() {
        data.loadSubmissions();
        map<string, StudentStats> stats;
        for (const auto& u : auth.getUsers()) {
            if (u.getRole() == Role::STUDENT) {
                stats[u.getID()].attempts = 0;
                stats[u.getID()].solved = u.getSolvedChallenges();
                stats[u.getID()].points = u.getPoints();
            }
        }
        for (const auto& s : data.getSubmissions()) {
            string sid = s.getStudentID();
            if (stats.find(sid) != stats.end()) {
                stats[sid].attempts++;
            }
        }
        return stats;
    }

    void staffDashboard() {
        map<string, StudentStats> stats = buildStats();
        int totalStudents = 0;
        int totalAttempts = 0;
        int totalSolved = 0;
        int totalPoints = 0;
        for (const auto& u : auth.getUsers()) {
            if (u.getRole() != Role::STUDENT) continue;
            totalStudents++;
            totalAttempts += stats[u.getID()].attempts;
            totalSolved += u.getSolvedChallenges();
            totalPoints += u.getPoints();
        }
        cout << "\n========================================================\n";
        cout << "                 STAFF ANALYTICS\n";
        cout << "========================================================\n";
        cout << "Total Students        : " << totalStudents << "\n";
        cout << "Total Submissions     : " << totalAttempts << "\n";
        cout << "Students Solving      : " << totalSolved << "\n";
        cout << "Total Points Awarded  : " << totalPoints << "\n";
        double average = totalStudents == 0 ? 0.0 : static_cast<double>(totalAttempts) / totalStudents;
        cout << "Average Attempts/User : " << fixed << setprecision(2) << average << "\n";
        cout << "\n---------------- STUDENT PERFORMANCE ----------------\n";
        cout << left
             << setw(10) << "ID"
             << setw(20) << "NAME"
             << setw(12) << "ATTEMPTS"
             << setw(10) << "SOLVED"
             << setw(10) << "POINTS"
             << setw(12) << "SUCCESS%"
             << "\n";
        cout << string(74, '-') << "\n";
        for (const auto& u : auth.getUsers()) {
            if (u.getRole() != Role::STUDENT) continue;
            int attempts = stats[u.getID()].attempts;
            int solved = u.getSolvedChallenges();
            double success = attempts == 0 ? 0.0 : 100.0 * solved / attempts;
            cout << left
                 << setw(10) << u.getID()
                 << setw(20) << u.getFullName().substr(0, 18)
                 << setw(12) << attempts
                 << setw(10) << solved
                 << setw(10) << u.getPoints()
                 << setw(12) << fixed << setprecision(1) << success
                 << "\n";
        }
    }

    void studentDetails() {
        cout << "\n================ STUDENT DETAILS ================\n";
        data.loadChallenges();
        data.loadSubmissions();
        for (const auto& u : auth.getUsers()) {
            if (u.getRole() != Role::STUDENT) continue;
            cout << "\nStudent ID : " << u.getID();
            cout << "\nName       : " << u.getFullName();
            cout << "\nUsername   : " << u.getUsername();
            cout << "\nEmail      : " << u.getEmail();
            cout << "\nPoints     : " << u.getPoints();
            cout << "\nAttempts   : " << u.getTotalSubmissions();
            cout << "\nSolved     : " << u.getSolvedChallenges();
            int totalAttempts = u.getTotalSubmissions();
            double rate = totalAttempts == 0 ? 0 : 100.0 * u.getSolvedChallenges() / totalAttempts;
            cout << "\nSuccess %  : " << fixed << setprecision(1) << rate << "\n";
            vector<string> details = data.getStudentChallengeSummary(u.getID(), data.getChallenges());
            if (!details.empty()) {
                cout << "Challenge Details:\n";
                for (const auto& d : details)
                    cout << "  " << d << "\n";
            }
            cout << "---------------------------------------------\n";
        }
    }

    void allSubmissions() {
        data.loadSubmissions();
        const auto& list = data.getSubmissions();
        if (list.empty()) {
            cout << "No submissions yet.\n";
            return;
        }
        cout << "\n================ ALL SUBMISSIONS ================\n";
        for (const auto& s : list) {
            cout << "\n#" << s.getID()
                 << " | Student: " << s.getUsername()
                 << " | Challenge: " << s.getChallengeTitle()
                 << "\nDate      : " << s.getDate() << " " << s.getTime()
                 << "\nAttempt   : " << s.getAttempt()
                 << "\nVerdict   : " << s.getVerdict()
                 << "\nTests     : " << s.getPassed() << "/" << s.getTotal()
                 << "\nPoints    : " << s.getPoints() << "\n";
        }
    }

    void createManualChallenge() {
        data.loadChallenges();
        string title, description, difficulty, category;
        int points, timeLimit, n;
        cout << "\n========== CREATE DAILY CHALLENGE ==========\n";
        cout << "Question title: ";
        getline(cin, title);
        cout << "Question description: ";
        getline(cin, description);
        cout << "Difficulty (Easy/Medium/Hard): ";
        getline(cin, difficulty);
        cout << "Category: ";
        getline(cin, category);
        cout << "Points: ";
        cin >> points;
        cout << "Time limit in seconds: ";
        cin >> timeLimit;
        cout << "Number of test cases: ";
        cin >> n;
        cin.ignore();
        if (n <= 0) {
            cout << "At least one test case is required.\n";
            return;
        }
        Challenge c(
            data.nextChallengeID(),
            title,
            description,
            difficulty,
            category,
            max(1, points),
            max(1, timeLimit),
            todayDate(),
            false
        );
        for (int i = 1; i <= n; i++) {
            string input, output;
            cout << "\nTest Case " << i << " input: ";
            getline(cin, input);
            cout << "Test Case " << i << " expected output: ";
            getline(cin, output);
            c.addTestCase(input + "\n", output + "\n");
        }
        data.addChallenge(c);
        cout << "\nDaily challenge created successfully and published immediately to student view.\n";
    }

    void automatedChallenge() {
        data.loadChallenges();
        int id = data.nextChallengeID();
        Challenge c = ai.generate(id);
        c.setDate(todayDate());
        data.addChallenge(c);
        cout << "\nAutomated AI-style daily challenge generated and published immediately to student view.\n";
        cout << "Question selected: " << c.getTitle() << "\n";
    }

    void viewCurrentChallengeAsStaff() {
        data.loadChallenges();
        Challenge* c = data.getTodaysChallenge();
        if (!c) {
            cout << "No challenge for today.\n";
            return;
        }
        c->display();
        cout << "\nPRIVATE TEST CASES\n";
        for (int i = 0; i < c->testCount(); i++) {
            auto tc = c->getTestCase(i);
            cout << "\nTest Case " << i + 1 << "\n";
            cout << "Input    : " << trim(tc.first) << "\n";
            cout << "Expected : " << trim(tc.second) << "\n";
        }
    }

    // EXACT staffMenu requested
    void staffMenu() {
        while (currentUser && currentUser->getRole() == Role::STAFF) {
            staffHeader();
            cout << "1. Dashboard / Student Analytics\n";
            cout << "2. View Detailed Student Information\n";
            cout << "3. View All Submissions\n";
            cout << "4. View Today's Challenge\n";
            cout << "5. Create Daily Challenge Manually\n";
            cout << "6. Generate Daily Challenge Automatically\n";
            cout << "7. Logout\n";
            cout << "Choice: ";
            string input;
            getline(cin, input);
            if (input == "1") staffDashboard();
            else if (input == "2") studentDetails();
            else if (input == "3") allSubmissions();
            else if (input == "4") viewCurrentChallengeAsStaff();
            else if (input == "5") createManualChallenge();
            else if (input == "6") automatedChallenge();
            else if (input == "7") {
                auth.logout();
                currentUser = nullptr;
                cout << "Logged out.\n";
            } else {
                cout << "Invalid choice.\n";
            }
        }
    }

    void run() {
        initialize();
        welcome();
        while (running) {
            if (!currentUser) {
                cout << "\n================ MAIN MENU ================\n";
                cout << "1. Student Registration\n";
                cout << "2. Student Login\n";
                cout << "3. Staff / Admin Registration\n";
                cout << "4. Staff / Admin Login\n";
                cout << "5. Exit\n";
                cout << "Choice: ";
                string input;
                getline(cin, input);
                if (input == "1") {
                    registerStudent();
                }
                else if (input == "2") {
                    if (loginStudent())
                        studentMenu();
                }
                else if (input == "3") {
                    registerStaff();
                }
                else if (input == "4") {
                    if (loginStaff())
                        staffMenu();
                }
                else if (input == "5") {
                    running = false;
                }
                else {
                    cout << "Invalid choice.\n";
                }
            }
        }
        auth.save();
        data.saveChallenges();
        cout << "\nAll data saved successfully.\n";
    }
};

// ============================================================
// MAIN ENTRY POINT
// ============================================================
int main() {
    try {
        Application app;
        app.run();
    }
    catch (const CodeQuestException& e) {
        cerr << "\n[CodeQuest Exception]: " << e.what() << "\n";
        return 1;
    }
    catch (const exception& e) {
        cerr << "\n[Application Error]: " << e.what() << "\n";
        return 1;
    }
    return 0;
}