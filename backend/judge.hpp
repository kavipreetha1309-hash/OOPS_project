#ifndef CODEQUEST_JUDGE_HPP
#define CODEQUEST_JUDGE_HPP

#include <windows.h>
#include <string>
#include <vector>
#include <fstream>
#include <sstream>
#include <chrono>
#include <atomic>
#include <filesystem>
#include <memory>

#include "models.hpp"

namespace cq {

namespace fs = std::filesystem;

class Judge {
private:
    std::string workspaceDir;
    std::atomic<unsigned long long> runCounter{0};

    struct ProcessResult {
        std::string stdoutText;
        std::string stderrText;
        DWORD exitCode = 0;
        bool timedOut = false;
        int runtimeMs = 0;
    };

    static ProcessResult runProcessWithPipes(const std::string& commandLine,
                                             const std::string& stdinData,
                                             int timeoutMs,
                                             const std::string& workDir) {
        ProcessResult res;
        SECURITY_ATTRIBUTES sa{};
        sa.nLength = sizeof(SECURITY_ATTRIBUTES);
        sa.bInheritHandle = TRUE;
        sa.lpSecurityDescriptor = nullptr;

        HANDLE stdinRead = nullptr, stdinWrite = nullptr;
        HANDLE stdoutRead = nullptr, stdoutWrite = nullptr;
        HANDLE stderrRead = nullptr, stderrWrite = nullptr;

        if (!CreatePipe(&stdinRead, &stdinWrite, &sa, 0) ||
            !CreatePipe(&stdoutRead, &stdoutWrite, &sa, 0) ||
            !CreatePipe(&stderrRead, &stderrWrite, &sa, 0)) {
            res.exitCode = 1;
            res.stderrText = "Failed to create process pipes.";
            return res;
        }

        SetHandleInformation(stdinWrite, HANDLE_FLAG_INHERIT, 0);
        SetHandleInformation(stdoutRead, HANDLE_FLAG_INHERIT, 0);
        SetHandleInformation(stderrRead, HANDLE_FLAG_INHERIT, 0);

        STARTUPINFOA si{};
        si.cb = sizeof(STARTUPINFOA);
        si.dwFlags = STARTF_USESTDHANDLES | STARTF_USESHOWWINDOW;
        si.wShowWindow = SW_HIDE;
        si.hStdInput = stdinRead;
        si.hStdOutput = stdoutWrite;
        si.hStdError = stderrWrite;

        PROCESS_INFORMATION pi{};
        std::vector<char> cmdBuf(commandLine.begin(), commandLine.end());
        cmdBuf.push_back('\0');

        auto startTime = std::chrono::steady_clock::now();

        BOOL ok = CreateProcessA(
            nullptr,
            cmdBuf.data(),
            nullptr,
            nullptr,
            TRUE,
            CREATE_NO_WINDOW,
            nullptr,
            workDir.empty() ? nullptr : workDir.c_str(),
            &si,
            &pi
        );

        CloseHandle(stdinRead);
        CloseHandle(stdoutWrite);
        CloseHandle(stderrWrite);

        if (!ok) {
            CloseHandle(stdinWrite);
            CloseHandle(stdoutRead);
            CloseHandle(stderrRead);
            res.exitCode = 1;
            res.stderrText = "Failed to launch process.";
            return res;
        }

        if (!stdinData.empty()) {
            DWORD written = 0;
            WriteFile(stdinWrite, stdinData.data(), static_cast<DWORD>(stdinData.size()), &written, nullptr);
        }
        CloseHandle(stdinWrite);

        const size_t MAX_CAPTURE = 64 * 1024;
        char buf[4096];

        auto drainAvailable = [&](HANDLE pipe, std::string& target) {
            DWORD avail = 0;
            while (PeekNamedPipe(pipe, nullptr, 0, nullptr, &avail, nullptr) && avail > 0) {
                DWORD toRead = avail < sizeof(buf) ? avail : static_cast<DWORD>(sizeof(buf));
                DWORD bytesRead = 0;
                if (!ReadFile(pipe, buf, toRead, &bytesRead, nullptr) || bytesRead == 0) break;
                if (target.size() < MAX_CAPTURE) {
                    size_t take = std::min(static_cast<size_t>(bytesRead), MAX_CAPTURE - target.size());
                    target.append(buf, take);
                }
            }
        };

        while (true) {
            drainAvailable(stdoutRead, res.stdoutText);
            drainAvailable(stderrRead, res.stderrText);

            DWORD waitStatus = WaitForSingleObject(pi.hProcess, 15);
            if (waitStatus == WAIT_OBJECT_0) {
                drainAvailable(stdoutRead, res.stdoutText);
                drainAvailable(stderrRead, res.stderrText);
                break;
            }

            auto elapsed = std::chrono::duration_cast<std::chrono::milliseconds>(
                std::chrono::steady_clock::now() - startTime).count();
            if (elapsed >= timeoutMs) {
                res.timedOut = true;
                TerminateProcess(pi.hProcess, 1);
                WaitForSingleObject(pi.hProcess, 200);
                break;
            }
        }

        auto endTime = std::chrono::steady_clock::now();
        res.runtimeMs = static_cast<int>(
            std::chrono::duration_cast<std::chrono::milliseconds>(endTime - startTime).count());

        if (!res.timedOut) {
            GetExitCodeProcess(pi.hProcess, &res.exitCode);
        } else {
            res.exitCode = 124;
        }

        CloseHandle(stdoutRead);
        CloseHandle(stderrRead);
        CloseHandle(pi.hThread);
        CloseHandle(pi.hProcess);
        return res;
    }

    static void safeCleanup(const fs::path& dir) {
        std::error_code ec;
        fs::remove_all(dir, ec);
    }

public:
    explicit Judge(std::string dir = "data/judge_workspace") : workspaceDir(std::move(dir)) {
        std::error_code ec;
        fs::create_directories(workspaceDir, ec);
    }
    ~Judge() = default;

    // Evaluates submission using real g++ compilation + polymorphic BaseEvaluator
    void evaluate(Submission& sub, const Challenge& challenge, bool sampleOnly = false) {
        std::string source = sub.code; // direct friend-class access

        if (trim(source).empty()) {
            sub.verdict = "COMPILE_ERROR";
            sub.errorMessage = "Empty source code submitted.";
            sub.passed = 0;
            return;
        }

        if (source.find("main") == std::string::npos) {
            sub.verdict = "COMPILE_ERROR";
            sub.errorMessage = "error: missing int main() entry point.";
            sub.passed = 0;
            return;
        }

        unsigned long long ticket = ++runCounter;
        auto stamp = std::chrono::steady_clock::now().time_since_epoch().count();
        fs::path jobDir = fs::absolute(fs::path(workspaceDir) / ("job_" + std::to_string(ticket) + "_" + std::to_string(stamp)));
        std::error_code ec;
        fs::create_directories(jobDir, ec);

        fs::path srcFile = jobDir / "solution.cpp";
        fs::path exeFile = jobDir / "solution.exe";

        {
            std::ofstream out(srcFile, std::ios::binary);
            if (!out) {
                sub.verdict = "COMPILE_ERROR";
                sub.errorMessage = "Judge internal error: unable to write source file.";
                safeCleanup(jobDir);
                return;
            }
            out << source;
        }

        // Compile using g++ (C++17)
        std::string compileCmd = "g++ -std=c++17 -O2 -Wall \"" + srcFile.string() + "\" -o \"" + exeFile.string() + "\"";
        ProcessResult compRes = runProcessWithPipes(compileCmd, "", 15000, jobDir.string());

        if (compRes.timedOut) {
            sub.verdict = "COMPILE_ERROR";
            sub.errorMessage = "Compilation timed out after 15 seconds.";
            sub.passed = 0;
            safeCleanup(jobDir);
            return;
        }

        if (compRes.exitCode != 0 || !fs::exists(exeFile)) {
            sub.verdict = "COMPILE_ERROR";
            std::string msg = trim(compRes.stderrText);
            if (msg.empty()) msg = "Compilation failed with exit code " + std::to_string(compRes.exitCode);
            // Strip verbose local job directory paths for cleaner student output
            std::string dirPrefix = srcFile.string();
            size_t p;
            while ((p = msg.find(dirPrefix)) != std::string::npos) {
                msg.replace(p, dirPrefix.size(), "solution.cpp");
            }
            sub.errorMessage = msg;
            sub.passed = 0;
            safeCleanup(jobDir);
            return;
        }

        // Execute test cases using polymorphic evaluator
        std::unique_ptr<BaseEvaluator> evaluator(new ExactMatchEvaluator());

        int totalTests = sampleOnly ? challenge.getSampleCount() : challenge.testCount();
        if (totalTests == 0) totalTests = challenge.testCount();
        sub.total = totalTests;

        int passedCount = 0;
        int maxRuntimeMs = 0;
        std::string overallVerdict = "ACCEPTED";
        std::string firstError;
        std::vector<TestCaseResult> results;
        results.reserve(totalTests);

        int timeoutMs = std::max(500, std::min(10000, challenge.getTimeLimit() * 1000));

        for (int i = 0; i < totalTests; ++i) {
            const auto& tc = challenge.testCases[i];
            std::string inputData = tc.first;
            if (!inputData.empty() && inputData.back() != '\n') inputData.push_back('\n');

            std::string runCmd = "\"" + exeFile.string() + "\"";
            ProcessResult runRes = runProcessWithPipes(runCmd, inputData, timeoutMs, jobDir.string());

            TestCaseResult tcr;
            tcr.index = i + 1;
            tcr.input = tc.first;
            tcr.expected = tc.second;
            tcr.runtimeMs = runRes.runtimeMs;
            tcr.isSample = (i < challenge.getSampleCount());
            if (runRes.runtimeMs > maxRuntimeMs) maxRuntimeMs = runRes.runtimeMs;

            if (runRes.timedOut) {
                tcr.status = "TIME_LIMIT_EXCEEDED";
                tcr.actual = "[Execution killed: exceeded " + std::to_string(challenge.getTimeLimit()) + "s time limit]";
                if (overallVerdict == "ACCEPTED") {
                    overallVerdict = "TIME_LIMIT_EXCEEDED";
                    firstError = "Time Limit Exceeded on test case #" + std::to_string(i + 1) +
                                 " (>" + std::to_string(challenge.getTimeLimit()) + "s)";
                }
            } else if (runRes.exitCode != 0) {
                tcr.status = "RUNTIME_ERROR";
                tcr.actual = runRes.stderrText.empty()
                    ? ("[Process exited with code " + std::to_string(runRes.exitCode) + "]")
                    : trim(runRes.stderrText);
                if (overallVerdict == "ACCEPTED") {
                    overallVerdict = "RUNTIME_ERROR";
                    firstError = "Runtime Error on test case #" + std::to_string(i + 1) +
                                 " (exit code " + std::to_string(runRes.exitCode) + ")";
                }
            } else {
                tcr.actual = runRes.stdoutText;
                if (evaluator->evaluateTest(runRes.stdoutText, tc.second)) {
                    tcr.status = "PASSED";
                    passedCount++;
                } else {
                    tcr.status = "WRONG_ANSWER";
                    if (overallVerdict == "ACCEPTED") {
                        overallVerdict = "WRONG_ANSWER";
                        firstError = "Output mismatch on test case #" + std::to_string(i + 1);
                    }
                }
            }

            results.push_back(std::move(tcr));
        }

        sub.passed = passedCount;
        sub.verdict = overallVerdict;
        sub.runtimeMs = maxRuntimeMs;
        sub.errorMessage = firstError;
        sub.testResults = std::move(results);

        safeCleanup(jobDir);
    }
};

} // namespace cq

#endif
