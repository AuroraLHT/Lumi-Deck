import { useState } from "react";
import { Box, Button, HStack, Input, Select, Text, VStack } from "@chakra-ui/react";

import useChamberPldCall from "../../hooks/useChamberPldCall";
import useChamberPldStore from "../../stores/chamberPld";
import { BypassBandBadge, Field, pressureControlState } from "./primitives";
import { Call, NumberOp, OpButton, ReplyText, SwitchOp, TwoNumberOp, operatorTitle, useReply } from "./controlPrimitives";

const GAUGE_OPTIONS = [
  { value: "", label: "(auto)" },
  { value: "IG1", label: "IG1" },
  { value: "CDG10", label: "CDG10" },
  { value: "CDG11", label: "CDG11" },
];

/**
 * Control first, then the setpoint: pld-service refuses a setpoint while
 * pressure control is off, and off (or any interlock) clears it -- so the row
 * is disabled until control is on.
 *
 * The setpoint alone picks the regime (low: IG1/flow table, <= 2e-4 Torr;
 * high: CDG/PID, 3e-3..1e-1 Torr) -- a setpoint between them or above is
 * refused, so the gauge picker is advisory, not a regime override. In the high
 * regime the bypass valve turns by band; its state shows under the row.
 */
const SetPressureRow = ({ call, controlOff }: { call: Call; controlOff: boolean }) => {
  const [torr, setTorr] = useState("");
  const [gauge, setGauge] = useState("");
  const [reply, setReply] = useReply();
  const n = Number(torr);
  const valid = torr.trim() !== "" && Number.isFinite(n);
  return (
    <VStack align="stretch" spacing="1px">
      <HStack spacing={1}>
        <Input
          size="xs"
          type="number"
          w="76px"
          aria-label="Pressure setpoint"
          placeholder="Torr"
          isDisabled={controlOff}
          value={torr}
          onChange={(e) => setTorr(e.target.value)}
        />
        <Select size="xs" w="90px" aria-label="Gauge" isDisabled={controlOff} value={gauge} onChange={(e) => setGauge(e.target.value)}>
          {GAUGE_OPTIONS.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </Select>
        <Button
          size="xs"
          isLoading={call.busy}
          isDisabled={!call.canOperate || !valid || controlOff}
          title={operatorTitle(call, controlOff ? "Turn pressure control on first" : undefined)}
          onClick={() =>
            call
              .run((c) =>
                c.set_pressure({
                  torr: n,
                  gauge: gauge as "" | "IG1" | "CDG10" | "CDG11",
                  wait: false,
                })
              )
              .then((r) => setReply(r ?? null))
          }
        >
          Set
        </Button>
      </HStack>
      <ReplyText reply={reply} />
    </VStack>
  );
};

/**
 * MFC1 flow and the main chamber's pressure-control loop and its limits, as
 * fields for the Main chamber section (the ion gauges are with its vacuum).
 */
const GasFields = () => {
  const call = useChamberPldCall();
  const gas = useChamberPldStore((s) => s.chamber?.gas);
  const controlState = pressureControlState(gas);

  return (
      <VStack align="stretch" spacing={2}>
        <Field label="MFC1 setpoint (sccm)">
          <NumberOp
            call={call}
            label="MFC1 setpoint"
            unit="sccm"
            action="Set"
            step={0.1}
            op={(c, sccm) => c.set_mfc_flow({ mfc: 1, sccm })}
          />
        </Field>
        <Field label="Pressure control">
          <SwitchOp
            call={call}
            label=""
            // On from armed onward: `pressure_control` alone is only true while regulating.
            checked={controlState != null && controlState !== "off"}
            op={(c, on) => c.set_pressure_control({ on })}
          />
        </Field>
        <Field label="Pressure setpoint">
          <SetPressureRow call={call} controlOff={controlState === "off"} />
        </Field>
        {/* Its own row: a long band state beside the setpoint squeezes the label. */}
        <Box textAlign="right">
          <BypassBandBadge gas={gas} />
        </Box>
        <Field label="Flow limits (sccm)">
          <TwoNumberOp
            call={call}
            labelA="Min flow"
            labelB="Max flow"
            unitA="min sccm"
            unitB="max sccm"
            action="Set"
            op={(c, min_sccm, max_sccm) => c.set_pressure_flow_limits({ min_sccm, max_sccm })}
          />
        </Field>
        <Field label="Auto-tune high-regime PID">
          <OpButton call={call} op={(c) => c.tune_pressure({ on: true })}>
            Start
          </OpButton>
        </Field>
        <Field label="Cancel auto-tune">
          <OpButton call={call} variant="outline" op={(c) => c.tune_pressure({ on: false })}>
            Cancel
          </OpButton>
        </Field>
        {call.error && (
          <Text fontSize="xs" color="status.error">
            {call.error}
          </Text>
        )}
      </VStack>
  );
};

export default GasFields;
