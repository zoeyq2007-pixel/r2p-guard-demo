"""Optional email verification service for a private installation.

Credentials are read only from environment variables. This code is not run by
GitHub Pages and is not connected to the public demo.
"""

import os
import random
import smtplib
import time
from email.message import EmailMessage
from flask import Flask, jsonify, request

app = Flask(__name__)
codes = {}


def _send_code(address, code):
    host = os.environ.get("R2P_SMTP_HOST")
    sender = os.environ.get("R2P_SMTP_SENDER")
    password = os.environ.get("R2P_SMTP_PASSWORD")
    if not all((host, sender, password)):
        raise RuntimeError("Administrator must configure SMTP settings")
    port = int(os.environ.get("R2P_SMTP_PORT", "465"))
    message = EmailMessage()
    message["From"] = sender
    message["To"] = address
    message["Subject"] = "R2P-Guard 验证码"
    message.set_content(f"您的验证码是 {code}，5 分钟内有效。")
    with smtplib.SMTP_SSL(host, port, timeout=10) as smtp:
        smtp.login(sender, password)
        smtp.send_message(message)


@app.post("/send_code")
def send_code():
    address = str((request.get_json(silent=True) or {}).get("email", "")).strip().lower()
    if "@" not in address or len(address) > 254:
        return jsonify(success=False, message="邮箱地址无效"), 400
    previous = codes.get(address)
    if previous and time.time() - previous["sent_at"] < 60:
        return jsonify(success=False, message="请稍后重试"), 429
    code = f"{random.SystemRandom().randrange(1_000_000):06d}"
    try:
        _send_code(address, code)
    except Exception:
        return jsonify(success=False, message="邮件服务未配置或暂不可用"), 503
    codes[address] = {"code": code, "sent_at": time.time()}
    return jsonify(success=True, message="验证码已发送")


@app.post("/verify_code")
def verify_code():
    data = request.get_json(silent=True) or {}
    address = str(data.get("email", "")).strip().lower()
    code = str(data.get("code", "")).strip()
    record = codes.get(address)
    if not record or time.time() - record["sent_at"] > 300:
        return jsonify(success=False, message="验证码不存在或已过期"), 400
    if not __import__("hmac").compare_digest(record["code"], code):
        return jsonify(success=False, message="验证码错误"), 400
    del codes[address]
    return jsonify(success=True, message="验证成功")


if __name__ == "__main__":
    app.run(host="127.0.0.1", port=8001, debug=False)
