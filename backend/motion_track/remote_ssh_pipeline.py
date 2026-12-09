"""Administrator-configured remote GVHMR adapter.

The original machine address, account, key path and remote commands are not
distributed. An administrator must provide the GPU service and output format.
"""

import os


def process_video_on_remote(video_path, output_dir="temp_gvhmr_output", f_mm=None):
    if not os.environ.get("R2P_REMOTE_HOST"):
        raise RuntimeError("GPU 服务尚未配置，请联系管理员设置服务器及权限")
    raise RuntimeError(
        "请由管理员接入 GVHMR GPU 服务，并将解码后的 "
        "joints_3d_global、joints_3d_incam 和 K_fullimg 返回给本地分析程序"
    )
