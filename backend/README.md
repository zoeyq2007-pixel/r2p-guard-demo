# 服务器与运动分析代码

此目录保存原项目中可公开的代码。GitHub Pages 只提供静态网页，**不会运行**这里的 Python 服务。

- `local_data_server.py`：基于原本地用户资料服务整理。需要管理员设置 `R2P_ADMIN_TOKEN` 才能启动，并只监听本机地址。真实资料保存在被忽略的 `runtime_data/`，不随仓库发布。
- `email_server.py`：基于原邮箱验证码服务整理。需要管理员提供 `R2P_SMTP_HOST`、`R2P_SMTP_PORT`、`R2P_SMTP_SENDER`、`R2P_SMTP_PASSWORD`。原文件中的邮箱授权码已移除。
- `motion_track/`：原项目的 Streamlit 运动分析界面、动作评分、姿态分析规则和相关代码。它依赖 OpenCV、NumPy、PyTorch、Streamlit、GVHMR 及模型权重。原远端 GPU 地址、SSH 配置和运行命令未公开；`remote_ssh_pipeline.py` 明确提示管理员接入。

公开网站中的登录、摄像头分析、个人视频上传和 AI 评估仍需专门部署后端、身份验证、存储和权限管理。当前仓库不包含任何真实用户记录、上传视频、分析结果、邮箱授权码或 SSH 密钥。
