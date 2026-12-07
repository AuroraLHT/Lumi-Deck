import { useEffect, useState } from "react";
import { Badge, Button, HStack, Text, VStack } from "@chakra-ui/react";

import useDriverCall from "../../hooks/useDriverCall";
import useChamberPldStore from "../../stores/chamberPld";
import useExperimentDriverNodeStore from "../../stores/nodes/experimentDriver";

/** "12 min", "1 h 5 min": how long the gun has been in standby. */
const elapsed = (sinceS: number, nowMs: number) => {
  const min = Math.max(0, Math.floor((nowMs / 1000 - sinceS) / 60));
  return min < 60 ? `${min} min` : `${Math.floor(min / 60)} h ${min % 60} min`;
};

const ua = (v: number | null | undefined) => (v == null ? "—" : `${v.toPrecision(3)} µA`);

/**
 * The RHEED gun's standby through the driver: the filament turned down to spare
 * it during a long gap, HV and optics left on. Standby is offered while the gun
 * is on and no emission search is open; in standby it shows the standby and
 * working currents and offers Resume, a minute before the next fire (the
 * filament ramps back at 30 mA/s). Nothing puts the gun in standby by itself.
 */
const RheedStandbyControl = () => {
  const standby = useExperimentDriverNodeStore((s) => s.state.rheed_standby);
  const searching = useExperimentDriverNodeStore((s) => s.state.rheed_search != null);
  const driverUp = useExperimentDriverNodeStore((s) => s.state.is_available);
  const gunOn = useChamberPldStore((s) => Boolean(s.chamber?.rheed?.filament_on && s.chamber?.rheed?.hv_on));
  const call = useDriverCall();
  // The reply with the standby state it left: shown only while that holds, so
  // "in standby" does not linger after a Resume from another panel.
  const [reply, setReply] = useState<{ text: string; standby: boolean } | null>(null);
  const [now, setNow] = useState(() => Date.now());

  // Keyed on the boolean, not the object: the object is rebuilt on every
  // heartbeat, which would restart the timer before it ever fired.
  const inStandby = standby != null;
  useEffect(() => {
    if (!inStandby) return;
    setNow(Date.now());
    const timer = window.setInterval(() => setNow(Date.now()), 30000);
    return () => window.clearInterval(timer);
  }, [inStandby]);

  if (!driverUp || (!standby && !gunOn)) return null;

  const send = (resume: boolean) =>
    call
      .run((c) => (resume ? c.rheed_resume() : c.rheed_standby({})))
      .then((r) => setReply(r?.message ? { text: r.message, standby: !resume } : null));

  return (
    <VStack align="stretch" spacing={1} aria-label="RHEED gun standby">
      <HStack spacing={2} flexWrap="wrap">
        {standby ? (
          <>
            <Badge colorScheme="purple" variant="solid" fontSize="0.65rem">
              Standby
            </Badge>
            <Text fontSize="xs" sx={{ fontVariantNumeric: "tabular-nums" }}>
              {standby.filament_ma} mA · {ua(standby.emission_ua)}
            </Text>
            <Text fontSize="xs" color="text.muted" sx={{ fontVariantNumeric: "tabular-nums" }}>
              working {standby.working_ma ?? "—"} mA · {ua(standby.working_emission_ua)} · for {elapsed(standby.since, now)}
            </Text>
            <Button
              size="xs"
              colorScheme="teal"
              ml="auto"
              isLoading={call.busy}
              isDisabled={!call.canOperate}
              title="Back to the working current (30 mA/s): resume a minute before the next fire."
              onClick={() => void send(true)}
            >
              Resume
            </Button>
          </>
        ) : (
          <Button
            size="xs"
            variant="outline"
            colorScheme="purple"
            isLoading={call.busy}
            isDisabled={!call.canOperate || searching}
            title={
              searching
                ? "Finish or abort the emission search first."
                : "Spare the filament during a long gap: HV and optics stay on, the filament steps down from 1500 mA until the emission is at most 2 µA (not below 1000 mA)."
            }
            onClick={() => void send(false)}
          >
            Standby
          </Button>
        )}
      </HStack>
      {reply && reply.standby === inStandby && (
        <Text fontSize="0.65rem" color="text.muted">
          {reply.text}
        </Text>
      )}
      {call.error && (
        <Text fontSize="xs" color="status.error">
          {call.error}
        </Text>
      )}
    </VStack>
  );
};

export default RheedStandbyControl;
