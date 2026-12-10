import { useCallback, useEffect, useState } from "react";

import { RheedCameraClient } from "../generated/lumi";
import useTransportStore from "../clients/transport";
import { CameraConfigForm } from "../components/VideoPlayer/CameraConfigModal";

/**
 * Reads and writes the RHEED camera's settings through the `rheed.camera`
 * capability over the shared LumiTransport, replacing the request/response
 * commands that used to ride the removed `ws://host/RHEED/data/live` socket.
 *
 * Unlike the streaming migrations this is a plain RPC pair, so there is no
 * subscription to own -- the modal fetches on open and writes on submit.
 */
const DEFAULT_CONFIG: CameraConfigForm = { exposure_time: 0, gain: 0 };

/** The last write's outcome, for the modal to show: a refused change used to go to the
 * console only, so the dialog looked as if it had worked (ITO-YSZ-01, 2026-12-09). */
export type CameraConfigStatus =
  | { kind: "idle" }
  | { kind: "saving" }
  | { kind: "saved" }
  | { kind: "error"; message: string };

const useRheedCameraConfig = (isOpen: boolean) => {
  const transport = useTransportStore((s) => s.transport);
  const [cameraConfig, setCameraConfig] = useState<CameraConfigForm>(DEFAULT_CONFIG);
  const [status, setStatus] = useState<CameraConfigStatus>({ kind: "idle" });

  useEffect(() => {
    if (!transport || !isOpen) return;
    let cancelled = false;
    setStatus({ kind: "idle" });

    new RheedCameraClient(transport)
      .get_camera_config()
      .then((config) => {
        if (cancelled) return;
        setCameraConfig({
          exposure_time: config.exposure_time ?? 0,
          gain: config.gain ?? 0,
        });
      })
      .catch((err) => {
        console.error("RheedCamera get_camera_config failed:", err);
        if (!cancelled) setStatus({ kind: "error", message: `Could not read the camera settings: ${errorText(err)}` });
      });

    return () => {
      cancelled = true;
    };
  }, [transport, isOpen]);

  const updateCameraConfig = useCallback(
    (form: CameraConfigForm) => {
      if (!transport) {
        setStatus({ kind: "error", message: "Not connected" });
        return;
      }
      // The form inputs yield strings; the capability's contract is typed, so
      // coerce rather than let the bridge reject the frame.
      const config = {
        exposure_time: Number(form.exposure_time),
        gain: Number(form.gain),
      };
      setStatus({ kind: "saving" });
      new RheedCameraClient(transport)
        .update_camera_config(config)
        .then(() => {
          setCameraConfig(config);
          setStatus({ kind: "saved" });
        })
        .catch((err) => {
          console.error("RheedCamera update_camera_config failed:", err);
          setStatus({ kind: "error", message: `The camera kept its old settings: ${errorText(err)}` });
        });
    },
    [transport]
  );

  return { cameraConfig, updateCameraConfig, status };
};

export default useRheedCameraConfig;

function errorText(err: unknown): string {
  if (err instanceof Error) return err.message;
  return typeof err === "string" ? err : JSON.stringify(err);
}
