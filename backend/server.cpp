#include <winsock2.h>
#include <ws2tcpip.h>
#include <windows.h>

#include <iostream>
#include <fstream>
#include <sstream>
#include <string>
#include <vector>
#include <map>
#include <set>
#include <thread>
#include <mutex>
#include <algorithm>
#include <filesystem>
#include <iomanip>
#include <cstdlib>

#include "json_utils.hpp"
#include "models.hpp"
#include "judge.hpp"
#include "data_manager.hpp"

#pragma comment(lib, "ws2_32.lib")

namespace fs = std::filesystem;
using namespace cq;

struct HttpRequest {
    std::string method;
    std::string path;
    std::string query;
    std::map<std::string, std::string> headers;
    std::string body;
};

struct HttpResponse {
    int status = 200;
    std::string contentType = "application/json; charset=utf-8";
    std::string body;
};

static std::string statusText(int code) {
    switch (code) {
        case 200: return "OK";
        case 201: return "Created";
        case 204: return "No Content";
        case 400: return "Bad Request";
        case 401: return "Unauthorized";
        case 403: return "Forbidden";
        case 404: return "Not Found";
        case 405: return "Method Not Allowed";
        case 500: return "Internal Server Error";
        default: return "OK";
    }
}

static std::string toLower(std::string s) {
    std::transform(s.begin(), s.end(), s.begin(),
                   [](unsigned char c) { return static_cast<char>(std::tolower(c)); });
    return s;
}

static std::string getMimeType(const fs::path& p) {
    std::string ext = toLower(p.extension().string());
    if (ext == ".html") return "text/html; charset=utf-8";
    if (ext == ".css")  return "text/css; charset=utf-8";
    if (ext == ".js" || ext == ".mjs") return "application/javascript; charset=utf-8";
    if (ext == ".json") return "application/json; charset=utf-8";
    if (ext == ".svg")  return "image/svg+xml";
    if (ext == ".png")  return "image/png";
    if (ext == ".jpg" || ext == ".jpeg") return "image/jpeg";
    if (ext == ".ico")  return "image/x-icon";
    if (ext == ".woff2") return "font/woff2";
    return "application/octet-stream";
}

class CodeQuestServer {
private:
    std::string frontendDir;
    std::string dataDir;
    Authentication auth;
    DataManager data;
    Judge judge;
    AIChallengeGenerator ai;
    std::mutex stateMutex;

    HttpResponse jsonError(int code, const std::string& msg) {
        return {code, "application/json; charset=utf-8", "{\"error\":" + jsonStr(msg) + "}"};
    }

    std::string extractBearerToken(const HttpRequest& req) {
        auto it = req.headers.find("authorization");
        if (it == req.headers.end()) return "";
        const std::string& val = it->second;
        if (val.size() > 7 && toLower(val.substr(0, 7)) == "bearer ") {
            return trim(val.substr(7));
        }
        return trim(val);
    }

    int computeStudentRank(const std::string& studentID) const {
        RankingRegistry<int> reg;
        for (const auto& u : auth.getUsers()) {
            if (u.getRole() == Role::STUDENT) {
                reg.addRecord(u.getID(), u.getPoints());
            }
        }
        reg.sortRecords();
        int rank = 1;
        for (const auto& rec : reg.getRecords()) {
            if (rec.first == studentID) return rank;
            rank++;
        }
        return 0;
    }

    std::string buildLeaderboardJson() const {
        // Compute First Blood per challenge & Fastest Accepted Submission globally
        std::map<int, std::string> firstBloodStudent;
        std::map<std::string, int> firstBloodCount;
        std::string fastestStudent;
        int fastestRuntime = 0;

        for (const auto& s : data.getSubmissions()) {
            if (s.getVerdict() != "ACCEPTED") continue;
            if (firstBloodStudent.find(s.getChallengeID()) == firstBloodStudent.end()) {
                firstBloodStudent[s.getChallengeID()] = s.getStudentID();
                firstBloodCount[s.getStudentID()]++;
            }
            if (s.getRuntimeMs() > 0 && (fastestRuntime == 0 || s.getRuntimeMs() < fastestRuntime)) {
                fastestRuntime = s.getRuntimeMs();
                fastestStudent = s.getStudentID();
            }
        }

        // Use generic OOP RankingRegistry<int> template
        RankingRegistry<int> registry;
        for (const auto& u : auth.getUsers()) {
            if (u.getRole() == Role::STUDENT) {
                registry.addRecord(u.getID(), u.getPoints());
            }
        }
        registry.sortRecords();

        std::ostringstream o;
        o << "[";
        int rank = 1;
        bool first = true;
        for (const auto& rec : registry.getRecords()) {
            const User* u = auth.findByID(rec.first);
            if (!u) continue;
            if (!first) o << ",";
            first = false;

            int attempts = data.getAttemptCount(u->getID());
            int solved = u->getSolvedChallenges();
            double accuracy = attempts == 0 ? 0.0 : (100.0 * solved / attempts);

            // Student's best runtime
            int bestRt = 0;
            for (const auto& s : data.getSubmissions()) {
                if (s.getStudentID() == u->getID() && s.getVerdict() == "ACCEPTED" && s.getRuntimeMs() > 0) {
                    if (bestRt == 0 || s.getRuntimeMs() < bestRt) bestRt = s.getRuntimeMs();
                }
            }

            std::vector<std::string> badges;
            if (firstBloodCount[u->getID()] > 0) badges.push_back("First Blood");
            if (!fastestStudent.empty() && fastestStudent == u->getID()) badges.push_back("Fastest Solution");
            if (u->getStreak() >= 7) badges.push_back("Streak Master");
            if (rank == 1 && u->getPoints() > 0) badges.push_back("Top Coder");

            o << "{"
              << "\"rank\":" << rank++ << ","
              << "\"id\":" << jsonStr(u->getID()) << ","
              << "\"username\":" << jsonStr(u->getUsername()) << ","
              << "\"fullName\":" << jsonStr(u->getFullName()) << ","
              << "\"points\":" << u->getPoints() << ","
              << "\"solvedChallenges\":" << solved << ","
              << "\"totalSubmissions\":" << attempts << ","
              << "\"accuracy\":" << std::fixed << std::setprecision(1) << accuracy << ","
              << "\"streak\":" << u->getStreak() << ","
              << "\"level\":" << u->getLevel() << ","
              << "\"bestRuntimeMs\":" << bestRt << ","
              << "\"firstBloodCount\":" << firstBloodCount[u->getID()] << ","
              << "\"badges\":[";
            for (size_t i = 0; i < badges.size(); ++i) {
                if (i > 0) o << ",";
                o << jsonStr(badges[i]);
            }
            o << "]}";
        }
        o << "]";
        return o.str();
    }

    std::string buildAnalyticsJson() const {
        int totalStudents = 0;
        int totalSolvedEntries = 0;
        int totalPoints = 0;
        int totalSubmissions = static_cast<int>(data.getSubmissions().size());
        int acceptedCount = 0;

        for (const auto& u : auth.getUsers()) {
            if (u.getRole() != Role::STUDENT) continue;
            totalStudents++;
            totalSolvedEntries += u.getSolvedChallenges();
            totalPoints += u.getPoints();
        }

        std::map<std::string, int> verdicts;
        verdicts["ACCEPTED"] = 0;
        verdicts["WRONG_ANSWER"] = 0;
        verdicts["TIME_LIMIT_EXCEEDED"] = 0;
        verdicts["COMPILE_ERROR"] = 0;
        verdicts["RUNTIME_ERROR"] = 0;

        // Last 7 days volume map
        std::vector<std::string> last7Days;
        std::map<std::string, int> dailyTotal;
        std::map<std::string, int> dailyAccepted;
        for (int i = -6; i <= 0; ++i) {
            std::string d = dateOffsetDays(i);
            last7Days.push_back(d);
            dailyTotal[d] = 0;
            dailyAccepted[d] = 0;
        }

        for (const auto& s : data.getSubmissions()) {
            verdicts[s.getVerdict()]++;
            if (s.getVerdict() == "ACCEPTED") acceptedCount++;
            if (dailyTotal.find(s.getDate()) != dailyTotal.end()) {
                dailyTotal[s.getDate()]++;
                if (s.getVerdict() == "ACCEPTED") dailyAccepted[s.getDate()]++;
            }
        }

        double passRate = totalSubmissions == 0 ? 0.0 : (100.0 * acceptedCount / totalSubmissions);
        double avgAttempts = totalStudents == 0 ? 0.0 : (static_cast<double>(totalSubmissions) / totalStudents);

        std::ostringstream o;
        o << "{"
          << "\"kpis\":{"
          << "\"totalStudents\":" << totalStudents << ","
          << "\"totalSubmissions\":" << totalSubmissions << ","
          << "\"totalChallenges\":" << data.getChallenges().size() << ","
          << "\"totalPointsAwarded\":" << totalPoints << ","
          << "\"totalSolvedEntries\":" << totalSolvedEntries << ","
          << "\"passRate\":" << std::fixed << std::setprecision(1) << passRate << ","
          << "\"avgAttemptsPerStudent\":" << std::fixed << std::setprecision(2) << avgAttempts
          << "},"
          << "\"errorBreakdown\":["
          << "{\"name\":\"ACCEPTED\",\"label\":\"Accepted\",\"count\":" << verdicts["ACCEPTED"] << ",\"color\":\"#10B981\"},"
          << "{\"name\":\"WRONG_ANSWER\",\"label\":\"Wrong Answer\",\"count\":" << verdicts["WRONG_ANSWER"] << ",\"color\":\"#F43F5E\"},"
          << "{\"name\":\"TIME_LIMIT_EXCEEDED\",\"label\":\"TLE\",\"count\":" << verdicts["TIME_LIMIT_EXCEEDED"] << ",\"color\":\"#F59E0B\"},"
          << "{\"name\":\"COMPILE_ERROR\",\"label\":\"Compile Error\",\"count\":" << verdicts["COMPILE_ERROR"] << ",\"color\":\"#A855F7\"},"
          << "{\"name\":\"RUNTIME_ERROR\",\"label\":\"Runtime Error\",\"count\":" << verdicts["RUNTIME_ERROR"] << ",\"color\":\"#FB923C\"}"
          << "],"
          << "\"dailyVolume\":[";
        for (size_t i = 0; i < last7Days.size(); ++i) {
            if (i > 0) o << ",";
            std::string d = last7Days[i];
            std::string shortLabel = d.size() >= 10 ? d.substr(5) : d;
            o << "{"
              << "\"date\":" << jsonStr(d) << ","
              << "\"label\":" << jsonStr(shortLabel) << ","
              << "\"total\":" << dailyTotal[d] << ","
              << "\"accepted\":" << dailyAccepted[d] << ","
              << "\"failed\":" << (dailyTotal[d] - dailyAccepted[d])
              << "}";
        }
        o << "],\"challengeStats\":[";
        bool firstC = true;
        for (const auto& c : data.getChallenges()) {
            if (!firstC) o << ",";
            firstC = false;
            int subCnt = 0, acCnt = 0;
            for (const auto& s : data.getSubmissions()) {
                if (s.getChallengeID() == c.getID()) {
                    subCnt++;
                    if (s.getVerdict() == "ACCEPTED") acCnt++;
                }
            }
            double rate = subCnt == 0 ? 0.0 : (100.0 * acCnt / subCnt);
            o << "{"
              << "\"id\":" << c.getID() << ","
              << "\"title\":" << jsonStr(c.getTitle()) << ","
              << "\"difficulty\":" << jsonStr(c.getDifficulty()) << ","
              << "\"submissions\":" << subCnt << ","
              << "\"accepted\":" << acCnt << ","
              << "\"successRate\":" << std::fixed << std::setprecision(1) << rate
              << "}";
        }
        o << "],\"students\":[";
        bool firstU = true;
        for (const auto& u : auth.getUsers()) {
            if (u.getRole() != Role::STUDENT) continue;
            if (!firstU) o << ",";
            firstU = false;
            int attempts = data.getAttemptCount(u.getID());
            int solved = u.getSolvedChallenges();
            double success = attempts == 0 ? 0.0 : (100.0 * solved / attempts);
            o << "{"
              << "\"id\":" << jsonStr(u.getID()) << ","
              << "\"username\":" << jsonStr(u.getUsername()) << ","
              << "\"fullName\":" << jsonStr(u.getFullName()) << ","
              << "\"email\":" << jsonStr(u.getEmail()) << ","
              << "\"points\":" << u.getPoints() << ","
              << "\"attempts\":" << attempts << ","
              << "\"solved\":" << solved << ","
              << "\"streak\":" << u.getStreak() << ","
              << "\"successRate\":" << std::fixed << std::setprecision(1) << success
              << "}";
        }
        o << "]}";
        return o.str();
    }

    HttpResponse handleApi(const HttpRequest& req) {
        std::lock_guard<std::mutex> lock(stateMutex);
        const std::string& p = req.path;
        const std::string& m = req.method;

        if (m == "OPTIONS") {
            return {204, "text/plain", ""};
        }

        // Health
        if (p == "/api/health" && m == "GET") {
            return {200, "application/json; charset=utf-8",
                    "{\"status\":\"ok\",\"engine\":\"MIT Code Quest C++17 Server\",\"compiler\":\"g++ (MSYS2 UCRT64)\"}"};
        }

        // Auth: Register
        if (p == "/api/auth/register" && m == "POST") {
            auto j = parseJson(req.body);
            std::string role = toLower(j.getString("role", "student"));
            std::string err, token;
            User* usr = nullptr;
            bool ok = false;
            if (role == "staff") {
                ok = auth.registerStaff(
                    j.getString("username"), j.getString("password"),
                    j.getString("fullName"), j.getString("email"),
                    j.getString("secretKey"), err, token, usr
                );
            } else {
                ok = auth.registerStudent(
                    j.getString("username"), j.getString("password"),
                    j.getString("fullName"), j.getString("email"),
                    err, token, usr
                );
            }
            if (!ok) return jsonError(400, err);
            int rank = usr->getRole() == Role::STUDENT ? computeStudentRank(usr->getID()) : 0;
            return {201, "application/json; charset=utf-8",
                    "{\"token\":" + jsonStr(token) + ",\"user\":" + usr->toJson() + ",\"rank\":" + std::to_string(rank) + "}"};
        }

        // Auth: Login
        if (p == "/api/auth/login" && m == "POST") {
            auto j = parseJson(req.body);
            std::string role = j.getString("role", "");
            std::transform(role.begin(), role.end(), role.begin(), ::toupper);
            std::string err, token;
            User* usr = nullptr;
            if (!auth.login(j.getString("username"), j.getString("password"), role, err, token, usr)) {
                return jsonError(401, err);
            }
            int rank = usr->getRole() == Role::STUDENT ? computeStudentRank(usr->getID()) : 0;
            return {200, "application/json; charset=utf-8",
                    "{\"token\":" + jsonStr(token) + ",\"user\":" + usr->toJson() + ",\"rank\":" + std::to_string(rank) + "}"};
        }

        // Auth: Logout
        if (p == "/api/auth/logout" && m == "POST") {
            std::string tok = extractBearerToken(req);
            if (!tok.empty()) auth.logout(tok);
            return {200, "application/json; charset=utf-8", "{\"ok\":true}"};
        }

        // Public-or-authed helper
        User* current = auth.getUserByToken(extractBearerToken(req));

        // Auth: Me
        if (p == "/api/auth/me" && m == "GET") {
            if (!current) return jsonError(401, "Not authenticated.");
            int rank = current->getRole() == Role::STUDENT ? computeStudentRank(current->getID()) : 0;
            int totalStudents = 0;
            for (const auto& u : auth.getUsers()) if (u.getRole() == Role::STUDENT) totalStudents++;
            int acceptedSubs = 0;
            for (const auto& s : data.getSubmissions()) {
                if (s.getStudentID() == current->getID() && s.getVerdict() == "ACCEPTED") acceptedSubs++;
            }
            double acc = current->getTotalSubmissions() == 0 ? 0.0 :
                         (100.0 * acceptedSubs / current->getTotalSubmissions());
            std::ostringstream o;
            o << "{\"user\":" << current->toJson()
              << ",\"rank\":" << rank
              << ",\"totalStudents\":" << totalStudents
              << ",\"totalChallenges\":" << data.getChallenges().size()
              << ",\"accuracy\":" << std::fixed << std::setprecision(1) << acc
              << "}";
            return {200, "application/json; charset=utf-8", o.str()};
        }

        // Challenges: Today
        if (p == "/api/challenges/today" && m == "GET") {
            Challenge* c = data.getTodaysChallenge();
            if (!c) return jsonError(404, "No daily challenge available.");
            bool isStaff = current && current->getRole() == Role::STAFF;
            bool solved = current ? data.hasSolved(current->getID(), c->getID()) : false;
            int attempts = current ? data.getAttemptCount(current->getID(), c->getID()) : 0;
            return {200, "application/json; charset=utf-8", c->toJson(isStaff, solved, attempts)};
        }

        // Challenges: List all
        if (p == "/api/challenges" && m == "GET") {
            bool isStaff = current && current->getRole() == Role::STAFF;
            std::ostringstream o;
            o << "[";
            const auto& list = data.getChallenges();
            for (size_t i = 0; i < list.size(); ++i) {
                if (i > 0) o << ",";
                bool solved = current ? data.hasSolved(current->getID(), list[i].getID()) : false;
                int attempts = current ? data.getAttemptCount(current->getID(), list[i].getID()) : 0;
                o << list[i].toJson(isStaff, solved, attempts);
            }
            o << "]";
            return {200, "application/json; charset=utf-8", o.str()};
        }

        // Challenges: Create Manual (Staff only)
        if (p == "/api/challenges" && m == "POST") {
            if (!current || current->getRole() != Role::STAFF) {
                return jsonError(403, "Staff access required.");
            }
            auto j = parseJson(req.body);
            std::string title = trim(j.getString("title"));
            std::string desc = trim(j.getString("description"));
            if (title.empty() || desc.empty()) {
                return jsonError(400, "Title and description are required.");
            }
            auto* testsArr = j.getArray("testCases");
            if (!testsArr || testsArr->empty()) {
                return jsonError(400, "At least one test case is required.");
            }
            std::string diff = j.getString("difficulty", "Easy");
            std::string cat = j.getString("category", "General");
            int pts = std::max(10, j.getInt("points", 50));
            int limit = std::max(1, std::min(10, j.getInt("timeLimit", 2)));
            std::string starter = j.getString("starterCode",
                "#include <iostream>\nusing namespace std;\n\nint main() {\n    // Write your C++ solution\n    \n    return 0;\n}\n");
            std::string cons = j.getString("constraints", "Standard input/output.");
            Challenge c(data.nextChallengeID(), title, desc, diff, cat, pts, limit, todayDate(), false, starter, cons, 2);
            for (const auto& tcVal : *testsArr) {
                std::string in = tcVal.getString("input");
                std::string exp = tcVal.getString("expected");
                if (!trim(exp).empty()) {
                    c.addTestCase(in + "\n", exp + "\n");
                }
            }
            if (c.testCount() == 0) return jsonError(400, "Valid test cases with expected output are required.");
            data.addChallenge(c);
            return {201, "application/json; charset=utf-8", c.toJson(true, false, 0)};
        }

        // Challenges: AI Generate (Staff only)
        if (p == "/api/challenges/generate" && m == "POST") {
            if (!current || current->getRole() != Role::STAFF) {
                return jsonError(403, "Staff access required.");
            }
            Challenge c = ai.generate(data.nextChallengeID());
            c.setDate(todayDate());
            data.addChallenge(c);
            return {201, "application/json; charset=utf-8", c.toJson(true, false, 0)};
        }

        // Challenges: Get by ID
        if (p.rfind("/api/challenges/", 0) == 0 && m == "GET") {
            int cid = 0;
            try { cid = std::stoi(p.substr(16)); } catch (...) { return jsonError(400, "Invalid challenge ID."); }
            Challenge* c = data.getChallengeByID(cid);
            if (!c) return jsonError(404, "Challenge not found.");
            bool isStaff = current && current->getRole() == Role::STAFF;
            bool solved = current ? data.hasSolved(current->getID(), c->getID()) : false;
            int attempts = current ? data.getAttemptCount(current->getID(), c->getID()) : 0;
            return {200, "application/json; charset=utf-8", c->toJson(isStaff, solved, attempts)};
        }

        // Submissions: Dry Run on Sample Tests (No DB write)
        if (p == "/api/submissions/run" && m == "POST") {
            if (!current) return jsonError(401, "Please sign in to run code.");
            auto j = parseJson(req.body);
            int cid = j.getInt("challengeId", 0);
            std::string code = j.getString("code");
            Challenge* c = data.getChallengeByID(cid);
            if (!c) return jsonError(404, "Challenge not found.");

            Submission tempSub(current->getID(), current->getUsername(), *c, 0, code);
            judge.evaluate(tempSub, *c, true);
            std::ostringstream o;
            o << "{\"mode\":\"run\",\"submission\":" << tempSub.toJson(false, true) << "}";
            return {200, "application/json; charset=utf-8", o.str()};
        }

        // Submissions: Official Submit
        if (p == "/api/submissions" && m == "POST") {
            if (!current) return jsonError(401, "Please sign in to submit code.");
            auto j = parseJson(req.body);
            int cid = j.getInt("challengeId", 0);
            std::string code = j.getString("code");
            Challenge* c = data.getChallengeByID(cid);
            if (!c) return jsonError(404, "Challenge not found.");

            int attemptNum = data.getAttemptCount(current->getID(), c->getID()) + 1;
            Submission sub(current->getID(), current->getUsername(), *c, attemptNum, code);
            current->addSubmission();

            judge.evaluate(sub, *c, false);

            bool alreadySolved = data.hasSolved(current->getID(), c->getID());
            bool awardedPoints = false;
            if (sub.getVerdict() == "ACCEPTED") {
                if (!alreadySolved) {
                    sub.setPoints(c->getPoints());
                    current->addPoints(c->getPoints());
                    current->addSolvedChallenge();
                    if (current->getStreak() == 0) current->setStreak(1);
                    else current->setStreak(current->getStreak() + 1);
                    awardedPoints = true;
                } else {
                    sub.setPoints(0);
                }
            }

            data.saveSubmission(sub);
            auth.save();

            std::ostringstream o;
            o << "{\"mode\":\"submit\","
              << "\"awardedPoints\":" << (awardedPoints ? "true" : "false") << ","
              << "\"alreadySolved\":" << (alreadySolved ? "true" : "false") << ","
              << "\"user\":" << current->toJson() << ","
              << "\"submission\":" << sub.toJson(false, true)
              << "}";
            return {200, "application/json; charset=utf-8", o.str()};
        }

        // Submissions: Current student history
        if (p == "/api/submissions/me" && m == "GET") {
            if (!current) return jsonError(401, "Not authenticated.");
            std::ostringstream o;
            o << "[";
            bool first = true;
            const auto& subs = data.getSubmissions();
            for (int i = static_cast<int>(subs.size()) - 1; i >= 0; --i) {
                if (subs[i].getStudentID() != current->getID()) continue;
                if (!first) o << ",";
                first = false;
                o << subs[i].toJson(true, false);
            }
            o << "]";
            return {200, "application/json; charset=utf-8", o.str()};
        }

        // Submissions: All (Staff only)
        if (p == "/api/submissions" && m == "GET") {
            if (!current || current->getRole() != Role::STAFF) {
                return jsonError(403, "Staff access required.");
            }
            std::ostringstream o;
            o << "[";
            const auto& subs = data.getSubmissions();
            bool first = true;
            for (int i = static_cast<int>(subs.size()) - 1; i >= 0; --i) {
                if (!first) o << ",";
                first = false;
                o << subs[i].toJson(true, false);
            }
            o << "]";
            return {200, "application/json; charset=utf-8", o.str()};
        }

        // Leaderboard
        if (p == "/api/leaderboard" && m == "GET") {
            return {200, "application/json; charset=utf-8", buildLeaderboardJson()};
        }

        // Staff Analytics Suite
        if (p == "/api/staff/analytics" && m == "GET") {
            if (!current || current->getRole() != Role::STAFF) {
                return jsonError(403, "Staff access required.");
            }
            return {200, "application/json; charset=utf-8", buildAnalyticsJson()};
        }

        // Staff Student Details
        if (p == "/api/staff/students" && m == "GET") {
            if (!current || current->getRole() != Role::STAFF) {
                return jsonError(403, "Staff access required.");
            }
            std::ostringstream o;
            o << "[";
            bool first = true;
            for (const auto& u : auth.getUsers()) {
                if (u.getRole() != Role::STUDENT) continue;
                if (!first) o << ",";
                first = false;
                int attempts = data.getAttemptCount(u.getID());
                double rate = attempts == 0 ? 0.0 : (100.0 * u.getSolvedChallenges() / attempts);
                o << "{\"user\":" << u.toJson()
                  << ",\"attempts\":" << attempts
                  << ",\"successRate\":" << std::fixed << std::setprecision(1) << rate
                  << ",\"challenges\":" << data.buildStudentChallengeSummaryJson(u.getID())
                  << "}";
            }
            o << "]";
            return {200, "application/json; charset=utf-8", o.str()};
        }

        return jsonError(404, "API endpoint not found: " + p);
    }

    HttpResponse handleStatic(const std::string& reqPath) {
        std::string rel = reqPath;
        if (rel == "/" || rel.empty()) rel = "/index.html";
        // Security: reject traversal
        if (rel.find("..") != std::string::npos) {
            return {403, "text/plain", "Forbidden"};
        }
        fs::path filePath = fs::path(frontendDir) / rel.substr(1);
        if (!fs::exists(filePath) || fs::is_directory(filePath)) {
            filePath = fs::path(frontendDir) / "index.html";
        }
        std::ifstream in(filePath, std::ios::binary);
        if (!in) {
            return {404, "text/plain", "File not found: " + rel};
        }
        std::ostringstream ss;
        ss << in.rdbuf();
        return {200, getMimeType(filePath), ss.str()};
    }

    static bool recvHttpRequest(SOCKET client, HttpRequest& req) {
        std::string buffer;
        char chunk[8192];
        size_t headerEnd = std::string::npos;

        // Read headers
        while ((headerEnd = buffer.find("\r\n\r\n")) == std::string::npos) {
            int n = recv(client, chunk, sizeof(chunk), 0);
            if (n <= 0) return false;
            buffer.append(chunk, n);
            if (buffer.size() > 64 * 1024) return false;
        }

        std::string headerPart = buffer.substr(0, headerEnd);
        req.body = buffer.substr(headerEnd + 4);

        std::istringstream hs(headerPart);
        std::string requestLine;
        if (!std::getline(hs, requestLine)) return false;
        if (!requestLine.empty() && requestLine.back() == '\r') requestLine.pop_back();

        std::istringstream rls(requestLine);
        std::string fullPath;
        rls >> req.method >> fullPath;
        if (req.method.empty()) return false;

        size_t qpos = fullPath.find('?');
        if (qpos != std::string::npos) {
            req.path = fullPath.substr(0, qpos);
            req.query = fullPath.substr(qpos + 1);
        } else {
            req.path = fullPath;
        }

        std::string line;
        while (std::getline(hs, line)) {
            if (!line.empty() && line.back() == '\r') line.pop_back();
            size_t colon = line.find(':');
            if (colon != std::string::npos) {
                std::string k = toLower(trim(line.substr(0, colon)));
                std::string v = trim(line.substr(colon + 1));
                req.headers[k] = v;
            }
        }

        size_t contentLength = 0;
        auto clIt = req.headers.find("content-length");
        if (clIt != req.headers.end()) {
            try { contentLength = static_cast<size_t>(std::stoul(clIt->second)); } catch (...) { contentLength = 0; }
        }
        if (contentLength > 2 * 1024 * 1024) return false;

        while (req.body.size() < contentLength) {
            int n = recv(client, chunk, sizeof(chunk), 0);
            if (n <= 0) break;
            req.body.append(chunk, n);
        }
        return true;
    }

    static void sendHttpResponse(SOCKET client, const HttpResponse& res) {
        std::ostringstream out;
        out << "HTTP/1.1 " << res.status << " " << statusText(res.status) << "\r\n"
            << "Content-Type: " << res.contentType << "\r\n"
            << "Content-Length: " << res.body.size() << "\r\n"
            << "Access-Control-Allow-Origin: *\r\n"
            << "Access-Control-Allow-Methods: GET, POST, PUT, DELETE, OPTIONS\r\n"
            << "Access-Control-Allow-Headers: Content-Type, Authorization\r\n"
            << "Cache-Control: no-cache\r\n"
            << "Connection: close\r\n\r\n";
        std::string head = out.str();
        send(client, head.data(), static_cast<int>(head.size()), 0);
        if (!res.body.empty()) {
            size_t sent = 0;
            while (sent < res.body.size()) {
                size_t toSend = std::min<size_t>(res.body.size() - sent, 65536);
                int n = send(client, res.body.data() + sent, static_cast<int>(toSend), 0);
                if (n <= 0) break;
                sent += n;
            }
        }
    }

    void handleClient(SOCKET client) {
        DWORD timeout = 15000;
        setsockopt(client, SOL_SOCKET, SO_RCVTIMEO, reinterpret_cast<const char*>(&timeout), sizeof(timeout));

        HttpRequest req;
        if (recvHttpRequest(client, req)) {
            HttpResponse res;
            try {
                if (req.path.rfind("/api/", 0) == 0) {
                    res = handleApi(req);
                } else {
                    res = handleStatic(req.path);
                }
            } catch (const std::exception& e) {
                res = jsonError(500, std::string("Server error: ") + e.what());
            }
            sendHttpResponse(client, res);
        }
        closesocket(client);
    }

public:
    CodeQuestServer(std::string fDir, std::string dDir)
        : frontendDir(std::move(fDir)),
          dataDir(std::move(dDir)),
          auth(dataDir),
          data(dataDir),
          judge(dataDir + "/judge_workspace") {}

    void initialize() {
        auth.load();
        data.loadChallenges();
        data.loadSubmissions();
        data.seedIfEmpty(auth);
    }

    int start(int port) {
        WSADATA wsa{};
        if (WSAStartup(MAKEWORD(2, 2), &wsa) != 0) {
            std::cerr << "WSAStartup failed.\n";
            return 1;
        }

        SOCKET listenSock = socket(AF_INET, SOCK_STREAM, IPPROTO_TCP);
        if (listenSock == INVALID_SOCKET) {
            std::cerr << "Socket creation failed.\n";
            WSACleanup();
            return 1;
        }

        int opt = 1;
        setsockopt(listenSock, SOL_SOCKET, SO_REUSEADDR, reinterpret_cast<const char*>(&opt), sizeof(opt));

        sockaddr_in addr{};
        addr.sin_family = AF_INET;
        addr.sin_addr.s_addr = INADDR_ANY;
        addr.sin_port = htons(static_cast<u_short>(port));

        if (bind(listenSock, reinterpret_cast<sockaddr*>(&addr), sizeof(addr)) == SOCKET_ERROR) {
            std::cerr << "Bind failed on port " << port << " (already in use?).\n";
            closesocket(listenSock);
            WSACleanup();
            return 1;
        }

        if (listen(listenSock, SOMAXCONN) == SOCKET_ERROR) {
            std::cerr << "Listen failed.\n";
            closesocket(listenSock);
            WSACleanup();
            return 1;
        }

        std::cout << "========================================================\n";
        std::cout << "   MIT CODE QUEST :: CYBER-ACADEMIC WEB SERVER LIVE\n";
        std::cout << "   URL      : http://localhost:" << port << "\n";
        std::cout << "   Frontend : " << fs::absolute(frontendDir).string() << "\n";
        std::cout << "   Data Dir : " << fs::absolute(dataDir).string() << "\n";
        std::cout << "   Accounts : Register through the frontend\n";
        std::cout << "   Staff registration requires ADMIN_SECRET_KEY\n";
        std::cout << "========================================================\n";
        std::cout.flush();

        while (true) {
            sockaddr_in clientAddr{};
            int clientLen = sizeof(clientAddr);
            SOCKET clientSock = accept(listenSock, reinterpret_cast<sockaddr*>(&clientAddr), &clientLen);
            if (clientSock == INVALID_SOCKET) continue;
            std::thread(&CodeQuestServer::handleClient, this, clientSock).detach();
        }

        closesocket(listenSock);
        WSACleanup();
        return 0;
    }
};

int main(int argc, char* argv[]) {
    int port = 8080;
    if (argc >= 2) {
        try { port = std::stoi(argv[1]); } catch (...) { port = 8080; }
    }

    // Locate frontend and data directories relative to executable or cwd
    fs::path baseDir = fs::current_path();
    if (!fs::exists(baseDir / "frontend")) {
        fs::path exePath = fs::path(argv[0]).parent_path();
        if (fs::exists(exePath.parent_path() / "frontend")) {
            baseDir = exePath.parent_path();
        } else if (fs::exists(baseDir / "mit-code-quest" / "frontend")) {
            baseDir = baseDir / "mit-code-quest";
        }
    }

    try {
        CodeQuestServer server((baseDir / "frontend").string(), (baseDir / "data").string());
        server.initialize();
        return server.start(port);
    } catch (const CodeQuestException& e) {
        std::cerr << "[CodeQuest Exception]: " << e.what() << "\n";
        return 1;
    } catch (const std::exception& e) {
        std::cerr << "[Fatal Error]: " << e.what() << "\n";
        return 1;
    }
}
