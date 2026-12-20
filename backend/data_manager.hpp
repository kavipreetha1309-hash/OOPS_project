#ifndef CODEQUEST_DATA_MANAGER_HPP
#define CODEQUEST_DATA_MANAGER_HPP

#include <vector>
#include <map>
#include <set>
#include <string>
#include <fstream>
#include <sstream>
#include <algorithm>
#include <random>
#include <ctime>
#include <filesystem>
#include <mutex>

#include "models.hpp"

namespace cq {

namespace fs = std::filesystem;

inline std::string generateToken() {
    static std::mt19937_64 rng(static_cast<unsigned long long>(std::time(nullptr)) ^ 0x9e3779b97f4a7c15ULL);
    static const char chars[] = "0123456789abcdef";
    std::string t;
    t.reserve(40);
    for (int i = 0; i < 40; ++i) {
        t.push_back(chars[rng() % 16]);
    }
    return t;
}

class Authentication {
private:
    std::vector<User> users;
    std::map<std::string, std::string> sessions; // token -> userID
    std::string usersFile;

public:
    explicit Authentication(std::string dir = DATA_DIR) {
        fs::create_directories(dir);
        usersFile = dir + "/users.db";
    }
    ~Authentication() = default;

    void load() {
        std::ifstream in(usersFile);
        if (!in) {
            users.clear();
            save();
            return;
        }
        users.clear();
        std::string line;
        while (std::getline(in, line)) {
            if (trim(line).empty()) continue;
            auto p = split(line);
            User u;
            if (u.load(p)) users.push_back(u);
        }
    }

    bool usernameExists(const std::string& username) const {
        for (const auto& u : users) {
            if (u.getUsername() == username) return true;
        }
        return false;
    }

    User* findByID(const std::string& id) {
        for (auto& u : users) {
            if (u.getID() == id) return &u;
        }
        return nullptr;
    }

    const User* findByID(const std::string& id) const {
        for (const auto& u : users) {
            if (u.getID() == id) return &u;
        }
        return nullptr;
    }

    bool registerStudent(const std::string& username, const std::string& password,
                         const std::string& name, const std::string& email,
                         std::string& outError, std::string& outToken, User*& outUser) {
        std::string u = trim(username), n = trim(name), e = trim(email);
        if (u.empty() || password.empty() || n.empty() || e.empty()) {
            outError = "All fields are required.";
            return false;
        }
        if (password.size() < 6) {
            outError = "Password must contain at least 6 characters.";
            return false;
        }
        if (usernameExists(u)) {
            outError = "Username is already taken.";
            return false;
        }
        int maxID = 1000;
        for (const auto& usr : users) {
            if (usr.getRole() == Role::STUDENT && usr.getID().size() > 1) {
                try { maxID = std::max(maxID, std::stoi(usr.getID().substr(1))); } catch (...) {}
            }
        }
        std::string id = "S" + std::to_string(maxID + 1);
        users.emplace_back(id, u, password, n, e, Role::STUDENT);
        save();
        outUser = &users.back();
        outToken = generateToken();
        sessions[outToken] = id;
        return true;
    }

    bool registerStaff(const std::string& username, const std::string& password,
                       const std::string& name, const std::string& email,
                       const std::string& secretKey,
                       std::string& outError, std::string& outToken, User*& outUser) {
        const std::string expectedSecret = configuredAdminSecretKey();
        if (expectedSecret.empty() || secretKey != expectedSecret) {
            outError = "Invalid Staff Master Secret Key. Access denied.";
            return false;
        }
        std::string u = trim(username), n = trim(name), e = trim(email);
        if (u.empty() || password.empty() || n.empty() || e.empty()) {
            outError = "All fields are required.";
            return false;
        }
        if (password.size() < 6) {
            outError = "Password must contain at least 6 characters.";
            return false;
        }
        if (usernameExists(u)) {
            outError = "Username is already taken.";
            return false;
        }
        int maxID = 100;
        for (const auto& usr : users) {
            if (usr.getRole() == Role::STAFF && usr.getID().size() > 2) {
                try { maxID = std::max(maxID, std::stoi(usr.getID().substr(2))); } catch (...) {}
            }
        }
        std::string id = "ST" + std::to_string(maxID + 1);
        users.emplace_back(id, u, password, n, e, Role::STAFF);
        save();
        outUser = &users.back();
        outToken = generateToken();
        sessions[outToken] = id;
        return true;
    }

    bool login(const std::string& username, const std::string& password, const std::string& roleStr,
               std::string& outError, std::string& outToken, User*& outUser) {
        Role expected = (roleStr == "STAFF") ? Role::STAFF : Role::STUDENT;
        for (auto& u : users) {
            if (u.getUsername() == trim(username) && u.checkPassword(password)) {
                if (!roleStr.empty() && u.getRole() != expected) {
                    outError = "Role mismatch: please switch to the correct portal tab.";
                    return false;
                }
                outToken = generateToken();
                sessions[outToken] = u.getID();
                outUser = &u;
                return true;
            }
        }
        outError = "Invalid username or password.";
        return false;
    }

    User* getUserByToken(const std::string& token) {
        auto it = sessions.find(token);
        if (it == sessions.end()) return nullptr;
        return findByID(it->second);
    }

    void logout(const std::string& token) {
        sessions.erase(token);
    }

    std::vector<User>& getUsers() { return users; }
    const std::vector<User>& getUsers() const { return users; }

    void save() const {
        std::ofstream out(usersFile);
        if (!out) throw DatabaseException(usersFile);
        for (const auto& u : users) {
            out << u; // Friend function operator<<
        }
    }
};

class DataManager {
private:
    std::string dataDir;
    std::string challengesFile;
    std::string submissionsFile;
    std::string codeDir;
    std::vector<Challenge> challenges;
    std::vector<Submission> submissions;

    void saveSubmissionCode(int id, const std::string& code) const {
        fs::create_directories(codeDir);
        std::ofstream out(codeDir + "/" + std::to_string(id) + ".cpp", std::ios::binary);
        if (out) out << code;
    }

    std::string loadSubmissionCode(int id) const {
        std::ifstream in(codeDir + "/" + std::to_string(id) + ".cpp", std::ios::binary);
        if (!in) return "";
        std::ostringstream ss;
        ss << in.rdbuf();
        return ss.str();
    }

public:
    explicit DataManager(std::string dir = DATA_DIR) : dataDir(std::move(dir)) {
        fs::create_directories(dataDir);
        challengesFile = dataDir + "/challenges.db";
        submissionsFile = dataDir + "/submissions.db";
        codeDir = dataDir + "/submissions_code";
        fs::create_directories(codeDir);
    }
    ~DataManager() = default;

    void loadChallenges() {
        std::ifstream in(challengesFile);
        if (!in) return;
        challenges.clear();
        std::string line;
        while (std::getline(in, line)) {
            if (trim(line).empty()) continue;
            Challenge c;
            if (c.deserialize(line)) challenges.push_back(c);
        }
    }

    void saveChallenges() const {
        std::ofstream out(challengesFile);
        if (!out) throw DatabaseException(challengesFile);
        for (const auto& c : challenges) {
            out << c.serialize() << "\n";
        }
    }

    void loadSubmissions() {
        std::ifstream in(submissionsFile);
        if (!in) return;
        submissions.clear();
        std::string line;
        int maxID = 0;
        while (std::getline(in, line)) {
            if (trim(line).empty()) continue;
            Submission s;
            if (s.deserialize(line)) {
                s.setCode(loadSubmissionCode(s.getID()));
                submissions.push_back(s);
                maxID = std::max(maxID, s.getID());
            }
        }
        Submission::setNextID(maxID);
    }

    void saveAllSubmissions() const {
        std::ofstream out(submissionsFile);
        if (!out) throw DatabaseException(submissionsFile);
        for (const auto& s : submissions) {
            s.save(out);
            if (!s.getCode().empty()) saveSubmissionCode(s.getID(), s.getCode());
        }
    }

    void saveSubmission(const Submission& s) {
        submissions.push_back(s);
        std::ofstream out(submissionsFile, std::ios::app);
        if (!out) throw DatabaseException(submissionsFile);
        s.save(out);
        saveSubmissionCode(s.getID(), s.getCode());
    }

    void addChallenge(const Challenge& c) {
        challenges.push_back(c);
        saveChallenges();
    }

    std::vector<Challenge>& getChallenges() { return challenges; }
    const std::vector<Challenge>& getChallenges() const { return challenges; }
    const std::vector<Submission>& getSubmissions() const { return submissions; }

    Challenge* getTodaysChallenge() {
        for (int i = static_cast<int>(challenges.size()) - 1; i >= 0; --i) {
            if (challenges[i].getDate() == todayDate()) return &challenges[i];
        }
        if (!challenges.empty()) return &challenges.back();
        return nullptr;
    }

    Challenge* getChallengeByID(int id) {
        for (auto& c : challenges) {
            if (c.getID() == id) return &c;
        }
        return nullptr;
    }

    int nextChallengeID() const {
        int id = 0;
        for (const auto& c : challenges) id = std::max(id, c.getID());
        return id + 1;
    }

    // Function overloading: getAttemptCount
    int getAttemptCount(const std::string& studentID, int challengeID) const {
        int count = 0;
        for (const auto& s : submissions) {
            if (s.getStudentID() == studentID && s.getChallengeID() == challengeID) count++;
        }
        return count;
    }

    int getAttemptCount(const std::string& studentID) const {
        int count = 0;
        for (const auto& s : submissions) {
            if (s.getStudentID() == studentID) count++;
        }
        return count;
    }

    bool hasSolved(const std::string& studentID, int challengeID) const {
        for (const auto& s : submissions) {
            if (s.getStudentID() == studentID && s.getChallengeID() == challengeID && s.getVerdict() == "ACCEPTED") {
                return true;
            }
        }
        return false;
    }

    int getSolvedCountForChallenge(int challengeID) const {
        std::set<std::string> solvers;
        for (const auto& s : submissions) {
            if (s.getChallengeID() == challengeID && s.getVerdict() == "ACCEPTED") {
                solvers.insert(s.getStudentID());
            }
        }
        return static_cast<int>(solvers.size());
    }

    void seedIfEmpty(Authentication& auth) {
        if (challenges.empty()) {
            Challenge c1(
                1, "Sum of 1 to N",
                "Read an integer N from standard input and print the sum of all integers from 1 to N inclusive. Use a 64-bit integer type to prevent overflow for large values of N.",
                "Easy", "Loops & Math", 50, 2, todayDate(), false,
                "#include <iostream>\nusing namespace std;\n\nint main() {\n    long long n;\n    if (cin >> n) {\n        // Write your solution here\n        cout << (n * (n + 1)) / 2 << \"\\n\";\n    }\n    return 0;\n}\n",
                "1 <= N <= 10^9\nTime Limit: 2s | Memory: 256MB",
                2
            );
            c1.addTestCase("5\n", "15\n");
            c1.addTestCase("10\n", "55\n");
            c1.addTestCase("1\n", "1\n");
            c1.addTestCase("100\n", "5050\n");
            challenges.push_back(c1);

            Challenge c2(
                2, "Even or Odd",
                "Read an integer N and print EVEN if it is divisible by 2, or ODD otherwise. Handle zero and negative integers properly.",
                "Easy", "Conditionals", 40, 2, dateOffsetDays(-1), false,
                "#include <iostream>\nusing namespace std;\n\nint main() {\n    long long n;\n    if (cin >> n) {\n        // Output EVEN or ODD\n        \n    }\n    return 0;\n}\n",
                "-10^9 <= N <= 10^9\nOutput must be uppercase.",
                2
            );
            c2.addTestCase("4\n", "EVEN\n");
            c2.addTestCase("7\n", "ODD\n");
            c2.addTestCase("0\n", "EVEN\n");
            c2.addTestCase("-13\n", "ODD\n");
            challenges.push_back(c2);

            Challenge c3(
                3, "Palindrome Check",
                "Read a single string word and print YES if it reads the same forwards and backwards, otherwise print NO.",
                "Medium", "Strings", 60, 2, dateOffsetDays(-2), false,
                "#include <iostream>\n#include <string>\n#include <algorithm>\nusing namespace std;\n\nint main() {\n    string s;\n    if (cin >> s) {\n        // Check if s is a palindrome\n        \n    }\n    return 0;\n}\n",
                "1 <= |S| <= 10^5\nLowercase English letters only.",
                2
            );
            c3.addTestCase("racecar\n", "YES\n");
            c3.addTestCase("hello\n", "NO\n");
            c3.addTestCase("madam\n", "YES\n");
            c3.addTestCase("codequest\n", "NO\n");
            challenges.push_back(c3);

            Challenge c4(
                4, "Fibonacci Number",
                "Given an integer N, compute and print the N-th Fibonacci number where F(0) = 0, F(1) = 1, and F(n) = F(n-1) + F(n-2).",
                "Medium", "Dynamic Programming", 80, 2, dateOffsetDays(-3), false,
                "#include <iostream>\nusing namespace std;\n\nint main() {\n    int n;\n    if (cin >> n) {\n        // Compute F(n) iteratively in O(N)\n        \n    }\n    return 0;\n}\n",
                "0 <= N <= 50\nUse long long for results.",
                2
            );
            c4.addTestCase("0\n", "0\n");
            c4.addTestCase("7\n", "13\n");
            c4.addTestCase("10\n", "55\n");
            c4.addTestCase("20\n", "6765\n");
            challenges.push_back(c4);

            Challenge c5(
                5, "Reverse an Array",
                "Read an integer N followed by N space-separated integers. Print the integers in reverse order separated by single spaces.",
                "Easy", "Arrays", 50, 2, dateOffsetDays(-4), false,
                "#include <iostream>\n#include <vector>\nusing namespace std;\n\nint main() {\n    int n;\n    if (!(cin >> n)) return 0;\n    vector<int> a(n);\n    for (int i = 0; i < n; ++i) cin >> a[i];\n    // Print in reverse order\n    \n    return 0;\n}\n",
                "1 <= N <= 10^4\n|A[i]| <= 10^9",
                2
            );
            c5.addTestCase("5\n1 2 3 4 5\n", "5 4 3 2 1\n");
            c5.addTestCase("3\n10 20 30\n", "30 20 10\n");
            c5.addTestCase("1\n42\n", "42\n");
            challenges.push_back(c5);

            Challenge c6(
                6, "Prime Number Validator",
                "Given an integer N, determine whether N is a prime number. Print PRIME if it is prime, otherwise print NOT_PRIME.",
                "Hard", "Number Theory", 100, 2, dateOffsetDays(-5), false,
                "#include <iostream>\nusing namespace std;\n\nint main() {\n    long long n;\n    if (cin >> n) {\n        // Optimize loop up to sqrt(n)\n        \n    }\n    return 0;\n}\n",
                "1 <= N <= 10^12\nNaive O(N) loops will trigger TLE!",
                2
            );
            c6.addTestCase("7\n", "PRIME\n");
            c6.addTestCase("12\n", "NOT_PRIME\n");
            c6.addTestCase("1\n", "NOT_PRIME\n");
            c6.addTestCase("997\n", "PRIME\n");
            challenges.push_back(c6);

            saveChallenges();
        }

        if (submissions.empty()) {
            struct SeedSub {
                std::string sid, uname;
                int cid, dayOff, attempt, pass, tot, pts, rt;
                std::string tm, verdict, err, code;
            };

            std::string acSum = "#include <iostream>\nusing namespace std;\nint main(){\n    long long n; cin >> n;\n    cout << n*(n+1)/2 << \"\\n\";\n    return 0;\n}\n";
            std::string acEven = "#include <iostream>\nusing namespace std;\nint main(){\n    long long n; cin >> n;\n    cout << (n%2==0 ? \"EVEN\" : \"ODD\") << \"\\n\";\n    return 0;\n}\n";
            std::string acPal = "#include <iostream>\n#include <algorithm>\nusing namespace std;\nint main(){\n    string s; cin >> s;\n    string r = s; reverse(r.begin(), r.end());\n    cout << (s==r ? \"YES\" : \"NO\") << \"\\n\";\n    return 0;\n}\n";
            std::string acFib = "#include <iostream>\nusing namespace std;\nint main(){\n    int n; cin >> n;\n    long long a=0,b=1;\n    for(int i=0;i<n;i++){long long c=a+b;a=b;b=c;}\n    cout << a << \"\\n\";\n    return 0;\n}\n";
            std::string acRev = "#include <iostream>\n#include <vector>\nusing namespace std;\nint main(){\n    int n; cin >> n;\n    vector<int> a(n); for(int &x:a) cin >> x;\n    for(int i=n-1;i>=0;i--) cout << a[i] << (i?\" \":\"\\n\");\n    return 0;\n}\n";
            std::string acPrime = "#include <iostream>\nusing namespace std;\nint main(){\n    long long n; cin >> n;\n    if(n<2){cout<<\"NOT_PRIME\\n\";return 0;}\n    for(long long i=2;i*i<=n;i++) if(n%i==0){cout<<\"NOT_PRIME\\n\";return 0;}\n    cout << \"PRIME\\n\";\n    return 0;\n}\n";

            std::vector<SeedSub> seeds = {
                {"S1001","kavya",6,-5,1,4,4,100,11,"09:12:04","ACCEPTED","",acPrime},
                {"S1002","arjun",6,-5,1,2,4,0,2004,"09:28:19","TIME_LIMIT_EXCEEDED","Time Limit Exceeded on test case #3 (>2s)",acPrime},
                {"S1002","arjun",6,-5,2,4,4,100,16,"09:44:50","ACCEPTED","",acPrime},
                {"S1003","priya",5,-4,1,3,3,50,14,"10:05:11","ACCEPTED","",acRev},
                {"S1004","rohan",5,-4,1,1,3,0,19,"10:21:00","WRONG_ANSWER","Output mismatch on test case #2",acRev},
                {"S1001","kavya",5,-4,1,3,3,50,9,"10:33:42","ACCEPTED","",acRev},
                {"S1004","rohan",5,-4,2,3,3,50,15,"10:49:18","ACCEPTED","",acRev},
                {"S1005","ananya",4,-3,1,0,4,0,0,"11:02:09","COMPILE_ERROR","error: expected ';' before 'return'",acFib},
                {"S1001","kavya",4,-3,1,4,4,80,10,"11:14:22","ACCEPTED","",acFib},
                {"S1002","arjun",4,-3,1,4,4,80,14,"11:25:03","ACCEPTED","",acFib},
                {"S1003","priya",4,-3,1,3,4,0,21,"11:41:17","WRONG_ANSWER","Output mismatch on test case #4",acFib},
                {"S1003","priya",4,-3,2,4,4,80,13,"11:58:02","ACCEPTED","",acFib},
                {"S1005","ananya",4,-3,2,4,4,80,18,"12:12:45","ACCEPTED","",acFib},
                {"S1006","dev",3,-2,1,1,4,0,26,"13:01:12","RUNTIME_ERROR","Runtime Error on test case #2 (exit code 3221225477)",acPal},
                {"S1001","kavya",3,-2,1,4,4,60,12,"13:18:30","ACCEPTED","",acPal},
                {"S1002","arjun",3,-2,1,4,4,60,11,"13:34:05","ACCEPTED","",acPal},
                {"S1004","rohan",3,-2,1,2,4,0,2005,"13:52:41","TIME_LIMIT_EXCEEDED","Time Limit Exceeded on test case #3 (>2s)",acPal},
                {"S1006","dev",3,-2,2,4,4,60,22,"14:11:19","ACCEPTED","",acPal},
                {"S1003","priya",2,-1,1,4,4,40,8,"15:02:14","ACCEPTED","",acEven},
                {"S1001","kavya",2,-1,1,4,4,40,7,"15:08:55","ACCEPTED","",acEven},
                {"S1002","arjun",2,-1,1,4,4,40,10,"15:19:40","ACCEPTED","",acEven},
                {"S1005","ananya",2,-1,1,2,4,0,15,"15:40:11","WRONG_ANSWER","Output mismatch on test case #3",acEven},
                {"S1005","ananya",2,-1,2,4,4,40,12,"15:52:09","ACCEPTED","",acEven},
                {"S1004","rohan",2,-1,1,4,4,40,11,"16:10:25","ACCEPTED","",acEven},
                {"S1002","arjun",1,0,1,4,4,50,12,"08:45:12","ACCEPTED","",acSum},
                {"S1001","kavya",1,0,1,4,4,50,8,"08:52:33","ACCEPTED","",acSum},
                {"S1003","priya",1,0,1,0,4,0,0,"09:10:04","COMPILE_ERROR","error: 'cout' was not declared in this scope",acSum},
                {"S1006","dev",1,0,1,2,4,0,17,"09:30:48","WRONG_ANSWER","Output mismatch on test case #3",acSum}
            };

            int id = 0;
            for (const auto& sd : seeds) {
                ++id;
                Challenge* ch = getChallengeByID(sd.cid);
                std::string ctitle = ch ? ch->getTitle() : ("Challenge #" + std::to_string(sd.cid));
                Submission sub(id, sd.sid, sd.uname, sd.cid, ctitle,
                               dateOffsetDays(sd.dayOff), sd.tm, sd.attempt,
                               sd.verdict, sd.pass, sd.tot, sd.pts, sd.rt, sd.err, sd.code);
                submissions.push_back(sub);
            }
            Submission::setNextID(id);
            saveAllSubmissions();

            // Sync user aggregates strictly from seeded submissions
            for (auto& u : auth.getUsers()) {
                if (u.getRole() != Role::STUDENT) continue;
                int pts = 0, total = 0;
                std::set<int> solvedSet;
                for (const auto& s : submissions) {
                    if (s.getStudentID() == u.getID()) {
                        total++;
                        pts += s.getPoints();
                        if (s.getVerdict() == "ACCEPTED") solvedSet.insert(s.getChallengeID());
                    }
                }
                u.setPoints(pts);
                u.setTotalSubmissions(total);
                u.setSolvedChallenges(static_cast<int>(solvedSet.size()));
            }
            auth.save();
        }
    }

    std::string buildStudentChallengeSummaryJson(const std::string& studentID) const {
        std::ostringstream o;
        o << "[";
        bool first = true;
        for (const auto& c : challenges) {
            int attempts = 0, bestAttempt = 0, bestRt = 0;
            bool solved = false;
            for (const auto& s : submissions) {
                if (s.getStudentID() != studentID || s.getChallengeID() != c.getID()) continue;
                attempts++;
                if (s.getVerdict() == "ACCEPTED") {
                    solved = true;
                    if (bestAttempt == 0 || s.getAttempt() < bestAttempt) bestAttempt = s.getAttempt();
                    if (bestRt == 0 || s.getRuntimeMs() < bestRt) bestRt = s.getRuntimeMs();
                }
            }
            if (attempts > 0) {
                if (!first) o << ",";
                first = false;
                o << "{"
                  << "\"challengeId\":" << c.getID() << ","
                  << "\"title\":" << jsonStr(c.getTitle()) << ","
                  << "\"difficulty\":" << jsonStr(c.getDifficulty()) << ","
                  << "\"attempts\":" << attempts << ","
                  << "\"solved\":" << (solved ? "true" : "false") << ","
                  << "\"bestAttempt\":" << bestAttempt << ","
                  << "\"bestRuntimeMs\":" << bestRt
                  << "}";
            }
        }
        o << "]";
        return o.str();
    }
};

// ============================================================
// AUTOMATED AI QUESTION GENERATOR
// ============================================================
class AIChallengeGenerator {
private:
    std::mt19937 rng;
    int pickIdx = 0;
public:
    AIChallengeGenerator() : rng(static_cast<unsigned>(std::time(nullptr))) {}
    ~AIChallengeGenerator() = default;

    Challenge generate(int id) {
        std::vector<int> types = {0, 1, 2, 3};
        int type = types[(pickIdx++ + (rng() % types.size())) % types.size()];

        if (type == 0) {
            Challenge c(
                id, "Factorial Modulus",
                "Read a non-negative integer N and compute N! modulo 1000000007.",
                "Medium", "Math & Modulo", 75, 2, todayDate(), true,
                "#include <iostream>\nusing namespace std;\n\nint main() {\n    const long long MOD = 1000000007;\n    int n;\n    if (cin >> n) {\n        // Compute n! % MOD\n        \n    }\n    return 0;\n}\n",
                "0 <= N <= 10^5\nPrint result modulo 10^9 + 7.", 2
            );
            c.addTestCase("5\n", "120\n");
            c.addTestCase("0\n", "1\n");
            c.addTestCase("10\n", "3628800\n");
            c.addTestCase("20\n", "146326063\n");
            return c;
        }
        if (type == 1) {
            Challenge c(
                id, "Count Vowels",
                "Read a single lowercase string S and print the total number of vowels (a, e, i, o, u) contained in it.",
                "Easy", "Strings", 45, 2, todayDate(), true,
                "#include <iostream>\n#include <string>\nusing namespace std;\n\nint main() {\n    string s;\n    if (cin >> s) {\n        // Count vowels in s\n        \n    }\n    return 0;\n}\n",
                "1 <= |S| <= 10^5\nAll characters are lowercase ASCII.", 2
            );
            c.addTestCase("codequest\n", "4\n");
            c.addTestCase("rhythm\n", "0\n");
            c.addTestCase("aeiou\n", "5\n");
            return c;
        }
        if (type == 2) {
            Challenge c(
                id, "Maximum Subarray Sum",
                "Read N followed by N integers (may be negative). Using Kadane's algorithm, print the largest possible sum of a contiguous non-empty subarray.",
                "Hard", "Algorithms", 110, 2, todayDate(), true,
                "#include <iostream>\n#include <vector>\n#include <algorithm>\nusing namespace std;\n\nint main() {\n    int n;\n    if (!(cin >> n)) return 0;\n    vector<long long> a(n);\n    for (int i = 0; i < n; ++i) cin >> a[i];\n    // Apply Kadane's Algorithm\n    \n    return 0;\n}\n",
                "1 <= N <= 10^5\n-10^9 <= A[i] <= 10^9", 2
            );
            c.addTestCase("5\n-2 1 -3 4 -1\n", "4\n");
            c.addTestCase("4\n5 4 -1 7\n", "15\n");
            c.addTestCase("3\n-5 -2 -9\n", "-2\n");
            return c;
        }
        Challenge c(
            id, "Power of Two",
            "Read an integer N and print YES if N is a power of two (1, 2, 4, 8, ...), otherwise print NO.",
            "Easy", "Bit Manipulation", 50, 2, todayDate(), true,
            "#include <iostream>\nusing namespace std;\n\nint main() {\n    long long n;\n    if (cin >> n) {\n        // Hint: n > 0 && (n & (n - 1)) == 0\n        \n    }\n    return 0;\n}\n",
            "-10^9 <= N <= 10^18\nUse bitwise operations.", 2
        );
        c.addTestCase("16\n", "YES\n");
        c.addTestCase("18\n", "NO\n");
        c.addTestCase("1\n", "YES\n");
        c.addTestCase("0\n", "NO\n");
        return c;
    }
};

} // namespace cq

#endif
