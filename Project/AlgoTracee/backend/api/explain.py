"""Beginner-friendly trace explanations and optional Gemini assistance."""
import json
import os
import urllib.error
import urllib.request

from django.conf import settings


def explain_step(step):
    line = step.get("line", "?")
    operation = step.get("operation")
    structures = step.get("structures") or []
    structure = structures[0] if structures else {}
    name = structure.get("name", "the data structure")
    kind = structure.get("kind", "data structure")
    items = structure.get("items") or []
    count = len(items)
    changed = structure.get("changed") or []
    descriptions = {
        "push": f"pushes an item onto the top of {name}",
        "pop": f"removes the top item from {name}",
        "enqueue": f"adds an item to the rear of {name}",
        "dequeue": f"removes an item from the front of {name}",
        "insert": f"inserts an item into {name}",
        "delete": f"deletes an item from {name}",
        "append": f"adds an item to the end of {name}",
        "traverse": f"visits items in {name}",
    }
    if operation in descriptions:
        message = f"Line {line} {descriptions[operation]}."
    elif operation == "other":
        message = f"Line {line} runs. Check the variables and structure snapshots to see its effect."
    else:
        message = f"Line {line} runs."
    if structures:
        message += f" {name} is shown as a {kind} and now contains {count} displayed item(s)."
        if changed:
            message += " Changed position(s): " + ", ".join(str(i) for i in changed) + "."
        elif operation not in (None, "other"):
            message += " No displayed index change was detected in this snapshot."
    else:
        message += " No supported data structure was detected in this snapshot."
    return message


def rule_answer(question, step=None, code_line=""):
    question = (question or "").lower()
    if "push" in question:
        return "Push adds a new item to the top of a stack."
    if "pop" in question:
        return "Pop removes the top item from a stack."
    if "dequeue" in question:
        return "Dequeue removes the item at the front of a queue."
    if "queue" in question or "enqueue" in question:
        return "A queue follows FIFO: the first item added is the first item removed."
    if "array" in question or "index" in question:
        return "An array stores items at indexes. In Python, the first index is 0."
    if "linked list" in question or "node" in question:
        return "A linked list contains nodes. Each node stores a value and a reference to the next node."
    if "time complexity" in question or "big o" in question:
        return "Time complexity describes how running time changes as the input size grows."
    if step and step.get("explanation"):
        return step["explanation"]
    if code_line:
        return "This line is part of the program: " + code_line.strip()
    return "Read the highlighted line together with the variables and structure snapshot to understand the recorded state."


def ask_gemini(question, step=None, code_line=""):
    api_key = os.getenv("GEMINI_API_KEY", "") or getattr(settings, "GEMINI_API_KEY", "")
    if not api_key:
        return None
    prompt = (
        "You are a friendly beginner-level computer science tutor. Explain in simple English in 2 to 4 sentences.\n\n"
        f"Question: {question}\nCurrent code line: {code_line}\n"
        f"Current trace step: {json.dumps(step, default=str)}"
    )
    body = {"contents": [{"parts": [{"text": prompt}]}]}
    url = ("https://generativelanguage.googleapis.com/v1beta/models/"
           "gemini-2.0-flash:generateContent?key=" + api_key)
    request = urllib.request.Request(url, data=json.dumps(body).encode("utf-8"),
                                     headers={"Content-Type": "application/json"}, method="POST")
    try:
        with urllib.request.urlopen(request, timeout=10) as response:
            result = json.loads(response.read().decode("utf-8"))
        return result["candidates"][0]["content"]["parts"][0]["text"]
    except (urllib.error.URLError, urllib.error.HTTPError, KeyError, IndexError,
            ValueError, TimeoutError, UnicodeDecodeError):
        return None
    except Exception:
        return None
