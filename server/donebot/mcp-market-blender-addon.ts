/**
 * DoneBot built-in zero-dependency Blender Add-on (Blender 3.6 / 4.x / 5.x).
 * Protocol is wire-compatible with donebot-api's `blender-3d-mcp.mjs` and community `blender-mcp`.
 */
export const DONEBOT_BLENDER_ADDON_FILENAME = "donebot_blender_mcp_addon.py";

export const DONEBOT_BLENDER_ADDON_SOURCE = `bl_info = {
    "name": "DoneBot Blender MCP",
    "author": "DoneBot",
    "version": (1, 0, 0),
    "blender": (3, 6, 0),
    "location": "View3D > Sidebar > DoneBot MCP",
    "description": "Local loopback TCP bridge for DoneBot AI agents (zero external dependencies)",
    "category": "Interface",
}

import bpy
import contextlib
import io
import json
import os
import queue
import socket
import tempfile
import threading
import traceback


class _DoneBotMcpServer:
    def __init__(self):
        self._sock = None
        self._thread = None
        self._running = False
        self._port = 9876
        self._lock = threading.Lock()

    @property
    def running(self):
        return self._running

    @property
    def port(self):
        return self._port

    def start(self, port=9876):
        with self._lock:
            if self._running:
                return True, f"Already running on 127.0.0.1:{self._port}"
            self._port = int(port)
            srv = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
            srv.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
            srv.bind(("127.0.0.1", self._port))
            srv.listen(8)
            srv.settimeout(0.5)
            self._sock = srv
            self._running = True
            self._thread = threading.Thread(target=self._serve_loop, daemon=True)
            self._thread.start()
            return True, f"Listening on 127.0.0.1:{self._port}"

    def stop(self):
        with self._lock:
            self._running = False
            if self._sock is not None:
                try:
                    self._sock.close()
                except Exception:
                    pass
                self._sock = None
            return True, "Stopped"

    def _serve_loop(self):
        while self._running and self._sock is not None:
            try:
                conn, _addr = self._sock.accept()
            except socket.timeout:
                continue
            except OSError:
                break
            threading.Thread(target=self._handle_client, args=(conn,), daemon=True).start()

    def _handle_client(self, conn):
        with conn:
            conn.settimeout(60.0)
            chunks = []
            payload = None
            while True:
                try:
                    data = conn.recv(65536)
                except socket.timeout:
                    break
                if not data:
                    break
                chunks.append(data)
                raw = b"".join(chunks)
                try:
                    payload = json.loads(raw.decode("utf-8"))
                    break
                except json.JSONDecodeError:
                    if len(raw) > 8 * 1024 * 1024:
                        break
                    continue

            if not isinstance(payload, dict):
                resp = {"status": "error", "message": "Invalid JSON command payload"}
            else:
                resp = self._dispatch_on_main_thread(payload)

            try:
                encoded = (json.dumps(resp, ensure_ascii=False) + "\\n").encode("utf-8")
                conn.sendall(encoded)
            except OSError:
                pass

    def _dispatch_on_main_thread(self, command):
        result_q = queue.Queue(maxsize=1)

        def _run():
            try:
                result = _execute_command(command)
                result_q.put({"status": "success", "result": result})
            except Exception as exc:
                result_q.put({
                    "status": "error",
                    "message": str(exc),
                    "traceback": traceback.format_exc(),
                })
            return None

        bpy.app.timers.register(_run, first_interval=0.0)
        try:
            return result_q.get(timeout=55.0)
        except queue.Empty:
            return {"status": "error", "message": "Blender main-thread execution timed out"}


_SERVER = _DoneBotMcpServer()


def _execute_command(command):
    cmd_type = str(command.get("type") or "").strip()
    params = command.get("params") or {}
    if cmd_type == "get_scene_info":
        return _cmd_get_scene_info()
    if cmd_type == "get_object_info":
        return _cmd_get_object_info(params)
    if cmd_type == "get_viewport_screenshot":
        return _cmd_get_viewport_screenshot(params)
    if cmd_type == "execute_code":
        return _cmd_execute_code(params)
    raise ValueError(f"Unsupported command type: {cmd_type}")


def _cmd_get_scene_info():
    scene = bpy.context.scene
    objects = []
    for obj in scene.objects:
        objects.append({
            "name": obj.name,
            "type": obj.type,
            "location": [round(float(v), 4) for v in obj.location],
            "rotation_euler": [round(float(v), 4) for v in obj.rotation_euler],
            "scale": [round(float(v), 4) for v in obj.scale],
            "visible": bool(obj.visible_get()),
        })
    return {
        "name": scene.name,
        "blender_version": bpy.app.version_string,
        "render_engine": scene.render.engine,
        "resolution": [int(scene.render.resolution_x), int(scene.render.resolution_y)],
        "fps": int(scene.render.fps),
        "frame_current": int(scene.frame_current),
        "frame_range": [int(scene.frame_start), int(scene.frame_end)],
        "camera": scene.camera.name if scene.camera else None,
        "object_count": len(objects),
        "objects": objects,
    }


def _cmd_get_object_info(params):
    name = str(params.get("name") or "").strip()
    obj = bpy.data.objects.get(name)
    if obj is None:
        raise ValueError(f"Object not found: {name}")
    mats = [slot.material.name for slot in obj.material_slots if slot.material]
    mods = [{"name": m.name, "type": m.type} for m in obj.modifiers]
    return {
        "name": obj.name,
        "type": obj.type,
        "location": [round(float(v), 4) for v in obj.location],
        "rotation_euler": [round(float(v), 4) for v in obj.rotation_euler],
        "scale": [round(float(v), 4) for v in obj.scale],
        "dimensions": [round(float(v), 4) for v in obj.dimensions],
        "visible": bool(obj.visible_get()),
        "materials": mats,
        "modifiers": mods,
    }


def _cmd_get_viewport_screenshot(params):
    filepath = str(params.get("filepath") or "").strip()
    if not filepath:
        filepath = os.path.join(tempfile.gettempdir(), "donebot_blender_viewport.png")
    max_size = int(params.get("max_size") or 800)
    max_size = max(128, min(2048, max_size))

    target_area = None
    target_window = None
    for win in bpy.context.window_manager.windows:
        for area in win.screen.areas:
            if area.type == "VIEW_3D":
                target_window = win
                target_area = area
                break
        if target_area is not None:
            break

    if target_area is not None and target_window is not None:
        region = next((r for r in target_area.regions if r.type == "WINDOW"), None)
        override = {"window": target_window, "screen": target_window.screen, "area": target_area}
        if region is not None:
            override["region"] = region
        with bpy.context.temp_override(**override):
            bpy.ops.screen.screenshot_area(filepath=filepath)
    else:
        scene = bpy.context.scene
        prev_path = scene.render.filepath
        prev_fmt = scene.render.image_settings.file_format
        try:
            scene.render.filepath = filepath
            scene.render.image_settings.file_format = "PNG"
            bpy.ops.render.opengl(write_still=True)
        finally:
            scene.render.filepath = prev_path
            scene.render.image_settings.file_format = prev_fmt

    width = 0
    height = 0
    if os.path.exists(filepath):
        img = bpy.data.images.load(filepath, check_existing=False)
        try:
            width, height = int(img.size[0]), int(img.size[1])
            if width > max_size or height > max_size:
                scale = max_size / float(max(width, height))
                new_w = max(1, int(width * scale))
                new_h = max(1, int(height * scale))
                img.scale(new_w, new_h)
                img.filepath_raw = filepath
                img.file_format = "PNG"
                img.save()
                width, height = new_w, new_h
        finally:
            bpy.data.images.remove(img)

    return {"filepath": filepath, "width": width, "height": height}


def _cmd_execute_code(params):
    code = str(params.get("code") or "")
    if not code.strip():
        raise ValueError("Missing code")
    buf = io.StringIO()
    ns = {"bpy": bpy}
    with contextlib.redirect_stdout(buf):
        exec(code, ns, ns)
    return {"result": buf.getvalue()}


class DONEBOT_OT_StartMcpServer(bpy.types.Operator):
    bl_idname = "donebot_mcp.start_server"
    bl_label = "启动 MCP 服务"
    bl_description = "在 127.0.0.1 上启动 DoneBot Blender MCP 监听端口"

    def execute(self, context):
        port = context.scene.donebot_mcp_port
        try:
            _ok, msg = _SERVER.start(port=port)
            self.report({"INFO"}, msg)
            return {"FINISHED"}
        except Exception as exc:
            self.report({"ERROR"}, f"启动失败: {exc}")
            return {"CANCELLED"}


class DONEBOT_OT_StopMcpServer(bpy.types.Operator):
    bl_idname = "donebot_mcp.stop_server"
    bl_label = "停止 MCP 服务"
    bl_description = "停止 DoneBot Blender MCP 监听端口"

    def execute(self, context):
        _SERVER.stop()
        self.report({"INFO"}, "DoneBot MCP 服务已停止")
        return {"FINISHED"}


class DONEBOT_PT_McpPanel(bpy.types.Panel):
    bl_label = "DoneBot MCP"
    bl_idname = "DONEBOT_PT_mcp_panel"
    bl_space_type = "VIEW_3D"
    bl_region_type = "UI"
    bl_category = "DoneBot MCP"

    def draw(self, context):
        layout = self.layout
        scene = context.scene
        layout.prop(scene, "donebot_mcp_port")
        if _SERVER.running:
            layout.label(text=f"运行中: 127.0.0.1:{_SERVER.port}", icon="CHECKMARK")
            layout.operator("donebot_mcp.stop_server", icon="PAUSE")
        else:
            layout.label(text="未启动", icon="X")
            layout.operator("donebot_mcp.start_server", icon="PLAY")


_CLASSES = (
    DONEBOT_OT_StartMcpServer,
    DONEBOT_OT_StopMcpServer,
    DONEBOT_PT_McpPanel,
)


def register():
    for cls in _CLASSES:
        bpy.utils.register_class(cls)
    bpy.types.Scene.donebot_mcp_port = bpy.props.IntProperty(
        name="端口",
        default=9876,
        min=1024,
        max=65535,
    )


def unregister():
    _SERVER.stop()
    if hasattr(bpy.types.Scene, "donebot_mcp_port"):
        del bpy.types.Scene.donebot_mcp_port
    for cls in reversed(_CLASSES):
        bpy.utils.unregister_class(cls)


if __name__ == "__main__":
    register()
`;
