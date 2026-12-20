#ifndef CODEQUEST_JSON_UTILS_HPP
#define CODEQUEST_JSON_UTILS_HPP

#include <string>
#include <vector>
#include <map>
#include <sstream>
#include <iomanip>
#include <cctype>
#include <cstdlib>

namespace cq {

inline std::string jsonEscape(const std::string& s) {
    std::ostringstream o;
    for (unsigned char c : s) {
        switch (c) {
            case '"':  o << "\\\""; break;
            case '\\': o << "\\\\"; break;
            case '\b': o << "\\b";  break;
            case '\f': o << "\\f";  break;
            case '\n': o << "\\n";  break;
            case '\r': o << "\\r";  break;
            case '\t': o << "\\t";  break;
            default:
                if (c < 0x20) {
                    o << "\\u" << std::hex << std::setw(4) << std::setfill('0') << static_cast<int>(c) << std::dec;
                } else {
                    o << static_cast<char>(c);
                }
        }
    }
    return o.str();
}

inline std::string jsonStr(const std::string& s) {
    return "\"" + jsonEscape(s) + "\"";
}

// Lightweight recursive JSON value parser for REST request bodies
struct JsonValue {
    enum Type { NUL, BOOL, NUM, STR, ARR, OBJ } type = NUL;
    bool boolVal = false;
    double numVal = 0.0;
    std::string strVal;
    std::vector<JsonValue> arrVal;
    std::map<std::string, JsonValue> objVal;

    bool has(const std::string& key) const {
        return type == OBJ && objVal.find(key) != objVal.end();
    }

    std::string getString(const std::string& key, const std::string& def = "") const {
        if (!has(key)) return def;
        const auto& v = objVal.at(key);
        if (v.type == STR) return v.strVal;
        if (v.type == NUM) {
            std::ostringstream oss;
            oss << static_cast<long long>(v.numVal);
            return oss.str();
        }
        return def;
    }

    int getInt(const std::string& key, int def = 0) const {
        if (!has(key)) return def;
        const auto& v = objVal.at(key);
        if (v.type == NUM) return static_cast<int>(v.numVal);
        if (v.type == STR) {
            try { return std::stoi(v.strVal); } catch (...) { return def; }
        }
        return def;
    }

    bool getBool(const std::string& key, bool def = false) const {
        if (!has(key)) return def;
        const auto& v = objVal.at(key);
        if (v.type == BOOL) return v.boolVal;
        return def;
    }

    const std::vector<JsonValue>* getArray(const std::string& key) const {
        if (!has(key)) return nullptr;
        const auto& v = objVal.at(key);
        if (v.type == ARR) return &v.arrVal;
        return nullptr;
    }
};

class JsonParser {
    const std::string& s;
    size_t pos = 0;

    void skipWs() {
        while (pos < s.size() && std::isspace(static_cast<unsigned char>(s[pos]))) pos++;
    }

    void appendUtf8(std::string& out, unsigned int cp) {
        if (cp <= 0x7F) {
            out.push_back(static_cast<char>(cp));
        } else if (cp <= 0x7FF) {
            out.push_back(static_cast<char>(0xC0 | ((cp >> 6) & 0x1F)));
            out.push_back(static_cast<char>(0x80 | (cp & 0x3F)));
        } else if (cp <= 0xFFFF) {
            out.push_back(static_cast<char>(0xE0 | ((cp >> 12) & 0x0F)));
            out.push_back(static_cast<char>(0x80 | ((cp >> 6) & 0x3F)));
            out.push_back(static_cast<char>(0x80 | (cp & 0x3F)));
        }
    }

    std::string parseStringRaw() {
        std::string out;
        if (pos >= s.size() || s[pos] != '"') return out;
        pos++; // skip opening quote
        while (pos < s.size()) {
            char c = s[pos++];
            if (c == '"') break;
            if (c == '\\' && pos < s.size()) {
                char esc = s[pos++];
                switch (esc) {
                    case '"':  out.push_back('"');  break;
                    case '\\': out.push_back('\\'); break;
                    case '/':  out.push_back('/');  break;
                    case 'b':  out.push_back('\b'); break;
                    case 'f':  out.push_back('\f'); break;
                    case 'n':  out.push_back('\n'); break;
                    case 'r':  out.push_back('\r'); break;
                    case 't':  out.push_back('\t'); break;
                    case 'u':
                        if (pos + 4 <= s.size()) {
                            std::string hex = s.substr(pos, 4);
                            pos += 4;
                            unsigned int cp = 0;
                            std::stringstream ss;
                            ss << std::hex << hex;
                            ss >> cp;
                            appendUtf8(out, cp);
                        }
                        break;
                    default: out.push_back(esc); break;
                }
            } else {
                out.push_back(c);
            }
        }
        return out;
    }

    JsonValue parseNumber() {
        size_t start = pos;
        if (pos < s.size() && s[pos] == '-') pos++;
        while (pos < s.size() && std::isdigit(static_cast<unsigned char>(s[pos]))) pos++;
        if (pos < s.size() && s[pos] == '.') {
            pos++;
            while (pos < s.size() && std::isdigit(static_cast<unsigned char>(s[pos]))) pos++;
        }
        if (pos < s.size() && (s[pos] == 'e' || s[pos] == 'E')) {
            pos++;
            if (pos < s.size() && (s[pos] == '+' || s[pos] == '-')) pos++;
            while (pos < s.size() && std::isdigit(static_cast<unsigned char>(s[pos]))) pos++;
        }
        JsonValue v;
        v.type = JsonValue::NUM;
        try { v.numVal = std::stod(s.substr(start, pos - start)); } catch (...) { v.numVal = 0; }
        return v;
    }

    JsonValue parseArray() {
        JsonValue v;
        v.type = JsonValue::ARR;
        pos++; // skip '['
        skipWs();
        if (pos < s.size() && s[pos] == ']') { pos++; return v; }
        while (pos < s.size()) {
            skipWs();
            v.arrVal.push_back(parseValue());
            skipWs();
            if (pos < s.size() && s[pos] == ',') { pos++; continue; }
            if (pos < s.size() && s[pos] == ']') { pos++; break; }
            break;
        }
        return v;
    }

    JsonValue parseObject() {
        JsonValue v;
        v.type = JsonValue::OBJ;
        pos++; // skip '{'
        skipWs();
        if (pos < s.size() && s[pos] == '}') { pos++; return v; }
        while (pos < s.size()) {
            skipWs();
            if (pos >= s.size() || s[pos] != '"') break;
            std::string key = parseStringRaw();
            skipWs();
            if (pos < s.size() && s[pos] == ':') pos++;
            skipWs();
            v.objVal[key] = parseValue();
            skipWs();
            if (pos < s.size() && s[pos] == ',') { pos++; continue; }
            if (pos < s.size() && s[pos] == '}') { pos++; break; }
            break;
        }
        return v;
    }

public:
    explicit JsonParser(const std::string& input) : s(input) {}

    JsonValue parseValue() {
        skipWs();
        if (pos >= s.size()) return JsonValue{};
        char c = s[pos];
        if (c == '{') return parseObject();
        if (c == '[') return parseArray();
        if (c == '"') {
            JsonValue v;
            v.type = JsonValue::STR;
            v.strVal = parseStringRaw();
            return v;
        }
        if (c == 't' && s.compare(pos, 4, "true") == 0) {
            pos += 4;
            JsonValue v; v.type = JsonValue::BOOL; v.boolVal = true; return v;
        }
        if (c == 'f' && s.compare(pos, 5, "false") == 0) {
            pos += 5;
            JsonValue v; v.type = JsonValue::BOOL; v.boolVal = false; return v;
        }
        if (c == 'n' && s.compare(pos, 4, "null") == 0) {
            pos += 4;
            return JsonValue{};
        }
        if (c == '-' || std::isdigit(static_cast<unsigned char>(c))) {
            return parseNumber();
        }
        return JsonValue{};
    }
};

inline JsonValue parseJson(const std::string& body) {
    JsonParser p(body);
    return p.parseValue();
}

} // namespace cq

#endif
