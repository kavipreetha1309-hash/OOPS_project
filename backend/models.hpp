#ifndef CODEQUEST_MODELS_HPP
#define CODEQUEST_MODELS_HPP

#include <iostream>
#include <fstream>
#include <sstream>
#include <vector>
#include <map>
#include <set>
#include <string>
#include <algorithm>
#include <iomanip>
#include <ctime>
#include <cstdlib>
#include <cctype>
#include <exception>
#include <functional>

#include "json_utils.hpp"

namespace cq {

const std::string DATA_DIR = "data";

inline std::string configuredAdminSecretKey() {
    const char* key = std::getenv("ADMIN_SECRET_KEY");
    return key == nullptr ? "" : std::string(key);
}

// Forward declarations
class Challenge;
class User;
class Judge;
class Submission;

// ============================================================
// CUSTOM EXCEPTION CLASSES (Exception Handling)
// ============================================================
class CodeQuestException : public std::exception {
protected:
    std::string message;
public:
    explicit CodeQuestException(std::string msg) : message(std::move(msg)) {}
    ~CodeQuestException() noexcept override = default;
    const char* what() const noexcept override {
        return message.c_str();
    }
};

class DatabaseException : public CodeQuestException {
public:
    explicit DatabaseException(const std::string& dbName)
        : CodeQuestException("Critical Error: Unable to open or access database file -> " + dbName) {}
};

// ============================================================
// INLINE UTILITY FUNCTIONS
// ============================================================
inline std::string dateOffsetDays(int offsetDays) {
    std::time_t now = std::time(nullptr) + static_cast<std::time_t>(offsetDays) * 86400;
    std::tm* lt = std::localtime(&now);
    char buf[11];
    std::strftime(buf, sizeof(buf), "%Y-%m-%d", lt);
    return std::string(buf);
}

inline std::string todayDate() {
    return dateOffsetDays(0);
}

inline std::string currentTime() {
    std::time_t now = std::time(nullptr);
    std::tm* lt = std::localtime(&now);
    char buf[9];
    std::strftime(buf, sizeof(buf), "%H:%M:%S", lt);
    return std::string(buf);
}

inline std::string trim(const std::string& s) {
    size_t a = s.find_first_not_of(" \t\r\n");
    if (a == std::string::npos) return "";
    size_t b = s.find_last_not_of(" \t\r\n");
    return s.substr(a, b - a + 1);
}

// Safe encode/decode for pipe-delimited flat-file persistence
inline std::string encodeField(const std::string& s) {
    std::string out;
    out.reserve(s.size() + 8);
    for (char c : s) {
        if (c == '\\') out += "\\\\";
        else if (c == '|') out += "\\p";
        else if (c == '\n') out += "\\n";
        else if (c == '\r') out += "\\r";
        else out.push_back(c);
    }
    return out;
}

inline std::string decodeField(const std::string& s) {
    std::string out;
    out.reserve(s.size());
    for (size_t i = 0; i < s.size(); ++i) {
        if (s[i] == '\\' && i + 1 < s.size()) {
            char next = s[++i];
            if (next == '\\') out.push_back('\\');
            else if (next == 'p') out.push_back('|');
            else if (next == 'n') out.push_back('\n');
            else if (next == 'r') out.push_back('\r');
            else out.push_back(next);
        } else {
            out.push_back(s[i]);
        }
    }
    return out;
}

// Function Overloading: split
inline std::vector<std::string> split(const std::string& s, char delim) {
    std::vector<std::string> result;
    std::string item;
    std::stringstream ss(s);
    while (std::getline(ss, item, delim)) {
        result.push_back(item);
    }
    if (!s.empty() && s.back() == delim) result.emplace_back("");
    return result;
}

inline std::vector<std::string> split(const std::string& s) {
    return split(s, '|');
}

inline std::string hashPassword(const std::string& s) {
    size_t h = std::hash<std::string>{}(s);
    std::stringstream ss;
    ss << std::hex << h;
    return ss.str();
}

// ============================================================
// INHERITANCE & RUN-TIME POLYMORPHISM: Evaluator Hierarchy
// ============================================================
class BaseEvaluator {
public:
    virtual ~BaseEvaluator() = default;
    virtual bool evaluateTest(const std::string& actual, const std::string& expected) = 0;
};

class ExactMatchEvaluator : public BaseEvaluator {
public:
    bool evaluateTest(const std::string& actual, const std::string& expected) override {
        std::istringstream x(actual), y(expected);
        std::string p, q;
        while (true) {
            bool ax = static_cast<bool>(x >> p);
            bool by = static_cast<bool>(y >> q);
            if (!ax || !by) return ax == by;
            if (p != q) return false;
        }
    }
};

// ============================================================
// CLASS TEMPLATE: Generic Ranking Registry
// ============================================================
template <typename T>
class RankingRegistry {
private:
    std::vector<std::pair<std::string, T>> records;
public:
    RankingRegistry() = default;
    ~RankingRegistry() = default;

    void addRecord(const std::string& key, T val) {
        records.push_back({key, val});
    }

    void sortRecords() {
        std::sort(records.begin(), records.end(),
            [](const std::pair<std::string, T>& a, const std::pair<std::string, T>& b) {
                return a.second > b.second;
            });
    }

    const std::vector<std::pair<std::string, T>>& getRecords() const {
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
    std::string id;
    std::string username;
    std::string passwordHash;
    std::string fullName;
    std::string email;
    Role role = Role::STUDENT;
    int points = 0;
    int totalSubmissions = 0;
    int solvedChallenges = 0;
    int streak = 0;

public:
    User() = default;
    User(std::string uid, std::string u, std::string p, std::string n, std::string e, Role r)
        : id(std::move(uid)), username(std::move(u)), passwordHash(hashPassword(p)),
          fullName(std::move(n)), email(std::move(e)), role(r) {}
    ~User() = default;

    // Function overloading: addPoints
    void addPoints(int p) { if (p > 0) points += p; }
    void addPoints(int p, int bonus) { if (p + bonus > 0) points += (p + bonus); }

    inline std::string getID() const { return id; }
    inline std::string getUsername() const { return username; }
    inline std::string getFullName() const { return fullName; }
    inline std::string getEmail() const { return email; }
    inline Role getRole() const { return role; }
    inline int getPoints() const { return points; }
    inline int getTotalSubmissions() const { return totalSubmissions; }
    inline int getSolvedChallenges() const { return solvedChallenges; }
    inline int getStreak() const { return streak; }

    void setPoints(int p) { points = p; }
    void setTotalSubmissions(int t) { totalSubmissions = t; }
    void setSolvedChallenges(int s) { solvedChallenges = s; }
    void setStreak(int st) { streak = st; }

    bool checkPassword(const std::string& p) const {
        return passwordHash == hashPassword(p);
    }

    void addSubmission() { totalSubmissions++; }
    void addSolvedChallenge() { solvedChallenges++; }

    int getLevel() const {
        return (points / 150) + 1;
    }

    int getLevelXp() const {
        return points % 150;
    }

    void save(std::ofstream& out) const {
        out << encodeField(id) << "|"
            << encodeField(username) << "|"
            << encodeField(passwordHash) << "|"
            << encodeField(fullName) << "|"
            << encodeField(email) << "|"
            << (role == Role::STAFF ? "STAFF" : "STUDENT") << "|"
            << points << "|"
            << totalSubmissions << "|"
            << solvedChallenges << "|"
            << streak << "\n";
    }

    bool load(const std::vector<std::string>& p) {
        if (p.size() < 9) return false;
        try {
            id = decodeField(p[0]);
            username = decodeField(p[1]);
            passwordHash = decodeField(p[2]);
            fullName = decodeField(p[3]);
            email = decodeField(p[4]);
            role = (p[5] == "STAFF") ? Role::STAFF : Role::STUDENT;
            points = std::stoi(p[6]);
            totalSubmissions = std::stoi(p[7]);
            solvedChallenges = std::stoi(p[8]);
            streak = (p.size() >= 10) ? std::stoi(p[9]) : 0;
            return true;
        } catch (...) {
            return false;
        }
    }

    std::string toJson() const {
        std::ostringstream o;
        o << "{"
          << "\"id\":" << jsonStr(id) << ","
          << "\"username\":" << jsonStr(username) << ","
          << "\"fullName\":" << jsonStr(fullName) << ","
          << "\"email\":" << jsonStr(email) << ","
          << "\"role\":" << jsonStr(role == Role::STAFF ? "STAFF" : "STUDENT") << ","
          << "\"points\":" << points << ","
          << "\"totalSubmissions\":" << totalSubmissions << ","
          << "\"solvedChallenges\":" << solvedChallenges << ","
          << "\"streak\":" << streak << ","
          << "\"level\":" << getLevel() << ","
          << "\"levelXp\":" << getLevelXp() << ","
          << "\"nextLevelXp\":150"
          << "}";
        return o.str();
    }

    friend std::ofstream& operator<<(std::ofstream& out, const User& u);
};

inline std::ofstream& operator<<(std::ofstream& out, const User& u) {
    u.save(out);
    return out;
}

// ============================================================
// CHALLENGE CLASS
// ============================================================
class Challenge {
private:
    int id = 0;
    std::string title;
    std::string description;
    std::string difficulty;
    std::string category;
    std::string date;
    int points = 50;
    int timeLimit = 2;
    bool automated = false;
    std::string starterCode;
    std::string constraints;
    int sampleCount = 2;
    std::vector<std::pair<std::string, std::string>> testCases;

public:
    Challenge() = default;
    Challenge(int i, std::string t, std::string d, std::string diff,
              std::string cat, int pts, int limit, std::string dt, bool ai,
              std::string starter = "", std::string cons = "", int samples = 2)
        : id(i), title(std::move(t)), description(std::move(d)),
          difficulty(std::move(diff)), category(std::move(cat)),
          date(std::move(dt)), points(pts), timeLimit(limit),
          automated(ai), starterCode(std::move(starter)),
          constraints(std::move(cons)), sampleCount(samples) {}
    ~Challenge() = default;

    // Function overloading: addTestCase
    void addTestCase(const std::string& input, const std::string& output) {
        testCases.push_back({input, output});
    }
    void addTestCase(const std::pair<std::string, std::string>& tc) {
        testCases.push_back(tc);
    }

    inline int getID() const { return id; }
    inline std::string getTitle() const { return title; }
    inline std::string getDescription() const { return description; }
    inline std::string getDifficulty() const { return difficulty; }
    inline std::string getCategory() const { return category; }
    inline std::string getDate() const { return date; }
    inline int getPoints() const { return points; }
    inline int getTimeLimit() const { return timeLimit; }
    inline bool isAutomated() const { return automated; }
    inline std::string getStarterCode() const { return starterCode; }
    inline std::string getConstraints() const { return constraints; }
    inline int getSampleCount() const { return std::min(sampleCount, static_cast<int>(testCases.size())); }
    inline const std::vector<std::pair<std::string, std::string>>& getTestCases() const { return testCases; }

    void setDate(const std::string& d) { date = d; }
    void setStarterCode(const std::string& sc) { starterCode = sc; }
    void setConstraints(const std::string& cs) { constraints = cs; }

    int testCount() const { return static_cast<int>(testCases.size()); }
    std::pair<std::string, std::string> getTestCase(int i) const { return testCases.at(i); }

    std::string serialize() const {
        std::ostringstream ss;
        ss << id << "|" << encodeField(title) << "|" << encodeField(description) << "|"
           << encodeField(difficulty) << "|" << encodeField(category) << "|" << encodeField(date) << "|"
           << points << "|" << timeLimit << "|" << (automated ? 1 : 0) << "|"
           << encodeField(starterCode) << "|" << encodeField(constraints) << "|"
           << sampleCount << "|" << testCases.size();
        for (const auto& tc : testCases) {
            ss << "|" << encodeField(tc.first) << "|" << encodeField(tc.second);
        }
        return ss.str();
    }

    bool deserialize(const std::string& line) {
        auto p = split(line);
        if (p.size() < 13) return false;
        try {
            id = std::stoi(p[0]);
            title = decodeField(p[1]);
            description = decodeField(p[2]);
            difficulty = decodeField(p[3]);
            category = decodeField(p[4]);
            date = decodeField(p[5]);
            points = std::stoi(p[6]);
            timeLimit = std::stoi(p[7]);
            automated = std::stoi(p[8]) == 1;
            starterCode = decodeField(p[9]);
            constraints = decodeField(p[10]);
            sampleCount = std::stoi(p[11]);
            int count = std::stoi(p[12]);
            testCases.clear();
            int pos = 13;
            for (int i = 0; i < count && pos + 1 < static_cast<int>(p.size()); ++i) {
                std::string in = decodeField(p[pos++]);
                std::string out = decodeField(p[pos++]);
                testCases.push_back({in, out});
            }
            return true;
        } catch (...) {
            return false;
        }
    }

    std::string toJson(bool includePrivateTests = false, bool solved = false, int attempts = 0) const {
        std::ostringstream o;
        int visibleCount = includePrivateTests ? testCount() : getSampleCount();
        o << "{"
          << "\"id\":" << id << ","
          << "\"title\":" << jsonStr(title) << ","
          << "\"description\":" << jsonStr(description) << ","
          << "\"difficulty\":" << jsonStr(difficulty) << ","
          << "\"category\":" << jsonStr(category) << ","
          << "\"date\":" << jsonStr(date) << ","
          << "\"points\":" << points << ","
          << "\"timeLimit\":" << timeLimit << ","
          << "\"automated\":" << (automated ? "true" : "false") << ","
          << "\"starterCode\":" << jsonStr(starterCode) << ","
          << "\"constraints\":" << jsonStr(constraints) << ","
          << "\"testCount\":" << testCount() << ","
          << "\"sampleCount\":" << getSampleCount() << ","
          << "\"solved\":" << (solved ? "true" : "false") << ","
          << "\"attempts\":" << attempts << ","
          << "\"samples\":[";
        for (int i = 0; i < getSampleCount(); ++i) {
            if (i > 0) o << ",";
            o << "{\"input\":" << jsonStr(trim(testCases[i].first))
              << ",\"output\":" << jsonStr(trim(testCases[i].second)) << "}";
        }
        o << "]";
        if (includePrivateTests) {
            o << ",\"testCases\":[";
            for (int i = 0; i < visibleCount; ++i) {
                if (i > 0) o << ",";
                o << "{\"index\":" << (i + 1)
                  << ",\"input\":" << jsonStr(trim(testCases[i].first))
                  << ",\"expected\":" << jsonStr(trim(testCases[i].second))
                  << ",\"isSample\":" << (i < getSampleCount() ? "true" : "false") << "}";
            }
            o << "]";
        }
        o << "}";
        return o.str();
    }

    // Operator overloading
    bool operator==(const Challenge& other) const {
        return this->id == other.id;
    }

    friend class Judge;
};

// ============================================================
// TEST CASE RESULT & DIFF STRUCT
// ============================================================
struct TestCaseResult {
    int index = 0;
    std::string status; // PASSED, WRONG_ANSWER, TIME_LIMIT_EXCEEDED, RUNTIME_ERROR
    std::string input;
    std::string expected;
    std::string actual;
    int runtimeMs = 0;
    bool isSample = false;

    std::string toJson() const {
        std::ostringstream o;
        o << "{"
          << "\"index\":" << index << ","
          << "\"status\":" << jsonStr(status) << ","
          << "\"input\":" << jsonStr(trim(input)) << ","
          << "\"expected\":" << jsonStr(trim(expected)) << ","
          << "\"actual\":" << jsonStr(trim(actual)) << ","
          << "\"runtimeMs\":" << runtimeMs << ","
          << "\"isSample\":" << (isSample ? "true" : "false")
          << "}";
        return o.str();
    }
};

// ============================================================
// SUBMISSION CLASS
// ============================================================
class Submission {
private:
    static int nextID;
    int submissionID = 0;
    std::string studentID;
    std::string username;
    int challengeID = 0;
    std::string challengeTitle;
    std::string date;
    std::string time;
    int attemptNumber = 0;
    std::string verdict = "PENDING";
    int passed = 0;
    int total = 0;
    int points = 0;
    int runtimeMs = 0;
    std::string code;
    std::string errorMessage;
    std::vector<TestCaseResult> testResults;

public:
    Submission() = default;
    Submission(std::string sid, std::string uname, const Challenge& c,
               int attempt, const std::string& source)
        : submissionID(++nextID), studentID(std::move(sid)), username(std::move(uname)),
          challengeID(c.getID()), challengeTitle(c.getTitle()),
          date(todayDate()), time(currentTime()), attemptNumber(attempt),
          verdict("PENDING"), passed(0), total(c.testCount()), points(0),
          runtimeMs(0), code(source) {}

    Submission(int id, std::string sid, std::string uname, int cid, std::string ctitle,
               std::string dt, std::string tm, int attempt, std::string v,
               int pass, int tot, int pts, int rt, std::string err, std::string src = "")
        : submissionID(id), studentID(std::move(sid)), username(std::move(uname)),
          challengeID(cid), challengeTitle(std::move(ctitle)),
          date(std::move(dt)), time(std::move(tm)), attemptNumber(attempt),
          verdict(std::move(v)), passed(pass), total(tot), points(pts),
          runtimeMs(rt), code(std::move(src)), errorMessage(std::move(err)) {}

    ~Submission() = default;

    inline int getID() const { return submissionID; }
    inline std::string getStudentID() const { return studentID; }
    inline std::string getUsername() const { return username; }
    inline int getChallengeID() const { return challengeID; }
    inline std::string getChallengeTitle() const { return challengeTitle; }
    inline std::string getDate() const { return date; }
    inline std::string getTime() const { return time; }
    inline int getAttempt() const { return attemptNumber; }
    inline std::string getVerdict() const { return verdict; }
    inline int getPassed() const { return passed; }
    inline int getTotal() const { return total; }
    inline int getPoints() const { return points; }
    inline int getRuntimeMs() const { return runtimeMs; }
    inline std::string getError() const { return errorMessage; }
    inline std::string getCode() const { return code; }
    inline const std::vector<TestCaseResult>& getTestResults() const { return testResults; }

    void setVerdict(const std::string& v) { verdict = v; }
    void setPassed(int p) { passed = p; }
    void setPoints(int p) { points = p; }
    void setRuntimeMs(int r) { runtimeMs = r; }
    void setError(const std::string& e) { errorMessage = e; }
    void setCode(const std::string& c) { code = c; }
    void setTestResults(const std::vector<TestCaseResult>& tr) { testResults = tr; }

    static void setNextID(int n) { nextID = n; }

    void save(std::ofstream& out) const {
        out << submissionID << "|"
            << encodeField(studentID) << "|"
            << encodeField(username) << "|"
            << challengeID << "|"
            << encodeField(challengeTitle) << "|"
            << encodeField(date) << "|"
            << encodeField(time) << "|"
            << attemptNumber << "|"
            << encodeField(verdict) << "|"
            << passed << "|"
            << total << "|"
            << points << "|"
            << runtimeMs << "|"
            << encodeField(errorMessage) << "\n";
    }

    bool deserialize(const std::string& line) {
        auto p = split(line);
        if (p.size() < 13) return false;
        try {
            submissionID = std::stoi(p[0]);
            studentID = decodeField(p[1]);
            username = decodeField(p[2]);
            challengeID = std::stoi(p[3]);
            challengeTitle = decodeField(p[4]);
            date = decodeField(p[5]);
            time = decodeField(p[6]);
            attemptNumber = std::stoi(p[7]);
            verdict = decodeField(p[8]);
            passed = std::stoi(p[9]);
            total = std::stoi(p[10]);
            points = std::stoi(p[11]);
            if (p.size() >= 14) {
                runtimeMs = std::stoi(p[12]);
                errorMessage = decodeField(p[13]);
            } else {
                runtimeMs = 12;
                errorMessage = decodeField(p[12]);
            }
            return true;
        } catch (...) {
            return false;
        }
    }

    std::string toJson(bool includeCode = false, bool includeTests = false) const {
        std::ostringstream o;
        o << "{"
          << "\"id\":" << submissionID << ","
          << "\"studentId\":" << jsonStr(studentID) << ","
          << "\"username\":" << jsonStr(username) << ","
          << "\"challengeId\":" << challengeID << ","
          << "\"challengeTitle\":" << jsonStr(challengeTitle) << ","
          << "\"date\":" << jsonStr(date) << ","
          << "\"time\":" << jsonStr(time) << ","
          << "\"attempt\":" << attemptNumber << ","
          << "\"verdict\":" << jsonStr(verdict) << ","
          << "\"passed\":" << passed << ","
          << "\"total\":" << total << ","
          << "\"points\":" << points << ","
          << "\"runtimeMs\":" << runtimeMs << ","
          << "\"errorMessage\":" << jsonStr(errorMessage);
        if (includeCode) {
            o << ",\"code\":" << jsonStr(code);
        }
        if (includeTests) {
            o << ",\"testResults\":[";
            for (size_t i = 0; i < testResults.size(); ++i) {
                if (i > 0) o << ",";
                o << testResults[i].toJson();
            }
            o << "]";
        }
        o << "}";
        return o.str();
    }

    friend class Judge;
};

inline int Submission::nextID = 0;

} // namespace cq

#endif
