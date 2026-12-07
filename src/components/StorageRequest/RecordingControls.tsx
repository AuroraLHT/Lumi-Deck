import { useState } from "react";
import { Badge, Box, Button, ButtonGroup, HStack, Input, InputGroup, InputRightAddon, Text, Tooltip, VStack, useToast } from "@chakra-ui/react";

import { StorageStatus, StorageStorageClient } from "../../generated/lumi";
import useTransportStore from "../../clients/transport";
import useStorageNodeStore from "../../stores/nodes/storage";
import { FRAME_INTERVAL_PRESETS, MAX_FRAME_INTERVAL_S, describeFrameInterval, validFrameInterval } from "./frameInterval";

/**
 * Preset buttons plus free entry for a frame interval. Used both before a
 * recording (the value start_recording takes) and during one (sent at once).
 */
export const FrameIntervalPicker = ({
  value,
  onPick,
  isDisabled,
  isLoading,
}: {
  value: number;
  onPick: (s: number) => void;
  isDisabled?: boolean;
  isLoading?: boolean;
}) => {
  const [text, setText] = useState("");
  const typed = validFrameInterval(text);
  return (
    <VStack align="stretch" spacing={1}>
      <ButtonGroup size="xs" isAttached variant="outline" isDisabled={isDisabled}>
        {FRAME_INTERVAL_PRESETS.map((p) => (
          <Button
            key={p.s}
            type="button"
            variant={value === p.s ? "solid" : "outline"}
            colorScheme={value === p.s ? "teal" : undefined}
            onClick={() => onPick(p.s)}
          >
            {p.label}
          </Button>
        ))}
      </ButtonGroup>
      <HStack spacing={1}>
        <InputGroup size="xs" w="110px">
          <Input
            type="number"
            min={0}
            max={MAX_FRAME_INTERVAL_S}
            aria-label="Frame interval in seconds"
            placeholder="other"
            isDisabled={isDisabled}
            isInvalid={text.trim() !== "" && typed === null}
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              // Enter would otherwise submit the panel's form.
              if (e.key === "Enter") {
                e.preventDefault();
                if (typed !== null) onPick(typed);
              }
            }}
          />
          <InputRightAddon>s</InputRightAddon>
        </InputGroup>
        <Button
          type="button"
          size="xs"
          variant="outline"
          isDisabled={isDisabled || typed === null}
          isLoading={isLoading}
          onClick={() => typed !== null && onPick(typed)}
        >
          Set
        </Button>
      </HStack>
    </VStack>
  );
};

/**
 * Pause/Resume and the time-lapse interval of the recording in progress. A
 * pause keeps the file open: frames, detections and integrations are not kept,
 * events and the chamber log are, so the timeline has no gap.
 */
export const RecordingPauseAndInterval = () => {
  const transport = useTransportStore((s) => s.transport);
  const paused = useStorageNodeStore((s) => s.state.paused);
  const interval = useStorageNodeStore((s) => s.state.frame_interval_s);
  const framesPaused = useStorageNodeStore((s) => s.state.frames_paused);
  const toast = useToast();
  const [busy, setBusy] = useState<"pause" | "interval" | null>(null);

  const run = async (kind: "pause" | "interval", op: (c: StorageStorageClient) => Promise<StorageStatus>) => {
    if (!transport) return;
    setBusy(kind);
    try {
      const status = await op(new StorageStorageClient(transport));
      if (!status.ok) toast({ title: "Refused", description: status.message, status: "warning", duration: 4000 });
    } catch (error) {
      toast({
        title: "Failed",
        description: error instanceof Error ? error.message : String(error),
        status: "error",
        duration: 4000,
      });
    } finally {
      setBusy(null);
    }
  };

  return (
    <VStack align="stretch" spacing={2}>
      <HStack spacing={2} flexWrap="wrap">
        {paused && (
          <Badge colorScheme="orange" variant="solid" fontSize="0.7rem">
            Paused
          </Badge>
        )}
        {framesPaused && (
          <Tooltip label="The disk guard stopped keeping frames to save space. Free disk to get them back; this is not a pause.">
            <Badge colorScheme="red" variant="subtle" fontSize="0.65rem">
              frames off (disk)
            </Badge>
          </Tooltip>
        )}
        <Button
          type="button"
          size="xs"
          colorScheme={paused ? "teal" : "orange"}
          variant={paused ? "solid" : "outline"}
          isDisabled={!transport}
          isLoading={busy === "pause"}
          title={
            paused
              ? "Keep frames, detections and integrations again"
              : "Stop keeping frames, detections and integrations; the file stays open and events and the chamber log go on"
          }
          onClick={() => run("pause", (c) => (paused ? c.resume_recording() : c.pause_recording()))}
        >
          {paused ? "Resume" : "Pause"}
        </Button>
        <Text fontSize="xs" color="text.muted">
          Keeping {describeFrameInterval(interval)}
        </Text>
      </HStack>
      <Box>
        <Text fontSize="0.65rem" color="text.muted" mb="2px">
          Frame interval (time-lapse during long waits; All before the next fire)
        </Text>
        <FrameIntervalPicker
          value={interval}
          isDisabled={!transport}
          isLoading={busy === "interval"}
          onPick={(s) => run("interval", (c) => c.set_frame_interval({ interval_s: s }))}
        />
      </Box>
    </VStack>
  );
};

const LEVEL_COLOR: Record<string, string> = {
  ok: "green",
  low: "yellow",
  critical: "red",
  frames_off: "red",
  unknown: "gray",
};

const LEVEL_NOTE: Record<string, string> = {
  low: "Disk space is low.",
  critical: "Disk critical: a new recording is refused.",
  frames_off: "Disk critical: frames are being dropped.",
};

const formatGb = (bytes: number) => `${(bytes / 1e9).toFixed(bytes < 1e10 ? 1 : 0)} GB`;

/** Free space on the recording disk, and the mover when it is moving recordings to the archive. */
export const DiskAndTiering = () => {
  const level = useStorageNodeStore((s) => s.state.disk?.level ?? null);
  const fraction = useStorageNodeStore((s) => s.state.disk?.free_fraction ?? null);
  const freeBytes = useStorageNodeStore((s) => s.state.disk?.free_bytes ?? null);
  const folder = useStorageNodeStore((s) => s.state.disk?.folder ?? null);
  const diskFull = useStorageNodeStore((s) => s.state.disk_full);
  const moving = useStorageNodeStore((s) => (s.state.tiering?.state === "moving" ? s.state.tiering.moving ?? "" : null));
  const passKind = useStorageNodeStore((s) => s.state.tiering?.pass_kind ?? null);
  const tierError = useStorageNodeStore((s) => s.state.tiering?.last_error ?? null);

  if (level == null && moving == null) return null;
  const note = diskFull ? "Disk full." : level ? LEVEL_NOTE[level] : undefined;
  return (
    <VStack align="stretch" spacing={1}>
      {level != null && (
        <HStack spacing={2} title={folder ?? undefined}>
          <Badge colorScheme={LEVEL_COLOR[level] ?? "gray"} variant="subtle" fontSize="0.65rem" textTransform="none">
            Disk {fraction != null ? `${Math.round(fraction * 100)}% free` : level}
          </Badge>
          {freeBytes != null && (
            <Text fontSize="xs" color="text.muted">
              {formatGb(freeBytes)}
            </Text>
          )}
          {note && (
            <Text fontSize="xs" color={level === "low" ? "status.warn" : "status.error"}>
              {note}
            </Text>
          )}
        </HStack>
      )}
      {moving != null && (
        <Text fontSize="xs" color="text.muted" noOfLines={1} title={moving || undefined}>
          Moving to the archive{passKind ? ` (${passKind})` : ""}: {moving || "…"}
        </Text>
      )}
      {tierError && (
        <Text fontSize="xs" color="status.warn" noOfLines={2} title={tierError}>
          Archive mover: {tierError}
        </Text>
      )}
    </VStack>
  );
};
