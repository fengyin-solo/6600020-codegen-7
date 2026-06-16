"""History storage service for replay mode — keeps in-memory snapshots and alarm records."""
import time
import threading
from typing import List, Dict, Any, Optional
from app.models.schemas import (
    DeviceSnapshot, ModbusRegister, AlarmRecord, HistorySnapshot, ReplayData
)
from app.services.modbus_service import MOCK_DEVICES

MAX_SNAPSHOTS = 7200
SNAPSHOT_INTERVAL = 1.0

_snapshots: List[HistorySnapshot] = []
_alarms: List[AlarmRecord] = []
_lock = threading.Lock()
_collector_thread: Optional[threading.Thread] = None
_running = False


def _generate_mock_values() -> List[Dict[str, Any]]:
    import random
    result = []
    for dev in MOCK_DEVICES:
        regs = []
        base_values = {
            "dev1": [("温度", 25.6, "°C"), ("湿度", 62.3, "%RH"), ("露点", 17.8, "°C")],
            "dev2": [("管道压力", 3.45, "MPa"), ("差压", 0.12, "kPa")],
            "dev3": [("转速", 1480, "RPM"), ("电流", 12.5, "A"), ("运行状态", 1, "")],
            "dev4": [("瞬时流量", 156.7, "L/min"), ("累计流量", 98234, "L")],
        }
        for addr, (name, base, unit) in enumerate(base_values.get(dev["id"], [])):
            noise = (random.random() - 0.5) * base * 0.04
            val = round(base + noise, 2)
            regs.append(ModbusRegister(address=addr, name=name, type="holding", value=val, unit=unit))
            if name == "温度" and val > 28:
                _alarms.append(AlarmRecord(
                    id=f"a_{time.time()}_{dev['id']}", device_id=dev["id"], register_name=name,
                    message=f"{dev['name']} {name}超限: {val}{unit}",
                    level="critical" if val > 30 else "warning",
                    timestamp=time.time() * 1000, acknowledged=False
                ))
        result.append(DeviceSnapshot(
            device_id=dev["id"], device_name=dev["name"],
            timestamp=time.time() * 1000, registers=regs
        ))
    return result


def _collect_loop():
    while _running:
        with _lock:
            devices = _generate_mock_values()
            _snapshots.append(HistorySnapshot(timestamp=time.time() * 1000, devices=devices))
            if len(_snapshots) > MAX_SNAPSHOTS:
                del _snapshots[:len(_snapshots) - MAX_SNAPSHOTS]
            if len(_alarms) > 500:
                del _alarms[:len(_alarms) - 500]
        time.sleep(SNAPSHOT_INTERVAL)


def start_collector():
    global _running, _collector_thread
    if _running:
        return
    _running = True
    _collector_thread = threading.Thread(target=_collect_loop, daemon=True)
    _collector_thread.start()


def stop_collector():
    global _running
    _running = False


def get_replay_data(start_time: float, end_time: float, device_ids: Optional[List[str]] = None) -> ReplayData:
    with _lock:
        filtered_snapshots = []
        for snap in _snapshots:
            if snap.timestamp < start_time or snap.timestamp > end_time:
                continue
            if device_ids:
                devs = [d for d in snap.devices if d.device_id in device_ids]
            else:
                devs = snap.devices
            if devs:
                filtered_snapshots.append(HistorySnapshot(timestamp=snap.timestamp, devices=devs))

        filtered_alarms = [
            a for a in _alarms
            if start_time <= a.timestamp <= end_time and (not device_ids or a.device_id in device_ids)
        ]

        return ReplayData(
            snapshots=filtered_snapshots,
            alarms=sorted(filtered_alarms, key=lambda a: a.timestamp),
            start_time=start_time,
            end_time=end_time
        )


def get_history_range() -> Dict[str, Any]:
    with _lock:
        if not _snapshots:
            return {"has_data": False}
        return {
            "has_data": True,
            "earliest": _snapshots[0].timestamp,
            "latest": _snapshots[-1].timestamp,
            "snapshot_count": len(_snapshots),
            "alarm_count": len(_alarms),
        }
