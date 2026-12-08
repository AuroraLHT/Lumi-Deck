import { Badge, HStack, Text, VStack } from "@chakra-ui/react";

import useChamberPldCall from "../../hooks/useChamberPldCall";
import useChamberPldStore from "../../stores/chamberPld";
import { Field, Section, pressureControlState } from "./primitives";
import { NumberOp, OpButton, ReplyText, useReply } from "./controlPrimitives";

/**
 * The bypass-valve stepper (an Arduino motor shield on its own pld-service
 * link). Shown only when pld-service has a bypass board configured.
 *
 * Moves are sent with `wait: false`, like the motion axes: a waited move holds
 * the call (and this section's busy state) until the valve gets there, and the
 * state stream shows the move anyway.
 *
 * Stop needs no control and has its own call, so a slow op here can never
 * leave it disabled. It is a plain button rather than a confirm: unlike STOP
 * motors it latches nothing, so there is nothing to undo. STOP motors also
 * stops the bypass and refuses bypass moves until Reset motors.
 *
 * Which end is home depends on the board's firmware. 2.13 homes at the OPEN
 * end: 0 is open, closed is about -travel, and Move to takes -travel..0
 * (`travel` is only reported by 2.13, so it marks that frame). 2.7 to 2.11 home
 * at the close end and count up to max_steps.
 *
 * 2.14-ca sets the close end by hand (MK) instead of calibrating the travel
 * (MT), so an unset travel there reads "close end not set (MK)".
 *
 * Move to needs the valve homed; Home, Open fully and
 * Move by work unhomed. All four are off while pld-service has bypass motor
 * movement disabled (`[bypass] motion = 0`, the default while the mechanism is
 * redesigned), while pressure control turns the valve by band, and while STOP
 * motors is latched (pld-service refuses moves in both): they are greyed out, as
 * in pld-gui. Stop, Speed and Release still work. Move by empties its field once sent, so a double click
 * can't move twice as far.
 *
 * Every reply goes to one full-width line at the bottom rather than under its
 * control: refusals here are long, and a reply squeezed in beside a field
 * re-flows the rows -- a click aimed at Move to can land on Move by.
 */
const BypassControls = () => {
  const call = useChamberPldCall();
  const stopCall = useChamberPldCall();
  const bypass = useChamberPldStore((s) => s.chamber?.bypass);
  const motorsStopped = useChamberPldStore((s) => Boolean(s.chamber?.motion?.motors_stopped));
  // Pressure control turns the valve by band in the high regime; manual moves are refused meanwhile.
  const bandState = useChamberPldStore((s) => s.chamber?.gas?.bypass_band_state || null);
  // Only while control is on: a failed turn switches it off, and its last state must not lock the valve.
  const controlOff = useChamberPldStore((s) => pressureControlState(s.chamber?.gas) === "off");
  const [reply, setReply] = useReply();

  if (!bypass?.present) return null;

  const maxSteps = bypass.max_steps ?? null;
  const maxRpm = bypass.max_rpm ?? null;
  const motionOff = bypass.motion_enabled === false;
  // 2.13's open-end frame. travel 0 = not calibrated yet: fall back to max_steps for the range.
  const openEndFrame = bypass.travel != null; // 2.13 and 2.14
  const travel = bypass.travel || maxSteps;
  const moveMin = openEndFrame ? (travel != null ? -travel : null) : 0;
  const moveMax = openEndFrame ? 0 : maxSteps;
  const moveRange =
    moveMin != null && moveMax != null ? `, ${moveMin}–${moveMax}` : openEndFrame ? ", ≤ 0" : "";
  const manualTravel = bypass.firmware === "2.14-ca";
  const bandHolds = bandState != null && !controlOff;
  const motionOffTitle = motionOff
    ? "Bypass motor movement is disabled in pld-service ([bypass] motion = 0)."
    : bandHolds
    ? "Pressure control is turning the valve by band; turn pressure control off to move it by hand."
    : motorsStopped
    ? "Motor stop is latched: Reset motors first."
    : undefined;
  const locked = motionOff || bandHolds || motorsStopped;

  return (
    <Section title="Bypass valve">
      <VStack align="stretch" spacing={2}>
        <Field label="Stop">
          <OpButton
            call={stopCall}
            colorScheme="red"
            title="Stop the bypass valve now (no control needed)."
            op={(c) => c.bypass_stop()}
            onReply={setReply}
          >
            STOP
          </OpButton>
        </Field>
        <Field label="Home / open fully">
          <HStack spacing={1} justify="flex-end">
            <OpButton
              call={call}
              isDisabled={locked}
              title={
                motionOffTitle ??
                (openEndFrame
                  ? "Run to the open end; position 0 there, closed is about -travel (firmware 2.13+)."
                  : "Run to the close switch; position 0 there.")
              }
              op={(c) => c.bypass_home({ wait: false })}
              onReply={setReply}
            >
              {openEndFrame ? "Home (open)" : "Home (close)"}
            </OpButton>
            <OpButton
              call={call}
              isDisabled={locked}
              title={motionOffTitle ?? "Run to the open switch; this also measures the open position."}
              op={(c) => c.bypass_open_fully({ wait: false })}
              onReply={setReply}
            >
              Open fully
            </OpButton>
          </HStack>
        </Field>
        {motionOff && (
          <Text fontSize="xs" color="status.warn">
            Motor movement disabled ([bypass] motion = 0): Home, Open fully and moves are refused.
          </Text>
        )}
        {motorsStopped && (
          <Text fontSize="xs" color="status.warn">
            Motor stop is latched: bypass moves are refused until Reset motors.
          </Text>
        )}
        {!motionOff && !bypass.homed && (
          <Text fontSize="xs" color="status.warn">
            Not homed: Move to is refused until Home.
          </Text>
        )}
        {openEndFrame && bypass.travel === 0 && (
          <Text fontSize="xs" color="status.warn">
            {manualTravel ? "Close end not set (MK)" : "Travel not calibrated (MT)"}: closed is not known yet, so Move to
            is bounded by max steps.
          </Text>
        )}
        {bandHolds && (
          <Text fontSize="xs" color="status.warn">
            Pressure control has the valve ({bandState}): manual moves are off until it is off.
          </Text>
        )}
        {bypass.close_alarm && (
          <Text fontSize="xs" color="status.warn">
            Close switch touched during a move (normal near the close end); clears at the next open-fully or MK.
          </Text>
        )}
        {bypass.drift_alarm && (
          <Text fontSize="xs" color="status.warn">
            Drift alarm: the last homing found {bypass.drift ?? "?"} steps of drift (over 250). Check the valve; a
            homing within the limit clears it.
          </Text>
        )}
        <Field label={`Move to (steps${moveRange})`}>
          <NumberOp
            call={call}
            label="Bypass position in steps"
            unit="steps"
            action="Move"
            step={1}
            integer
            isDisabled={locked}
            title={motionOffTitle}
            min={moveMin}
            max={moveMax}
            op={(c, steps) => c.bypass_move_to({ steps, wait: false })}
            onReply={setReply}
          />
        </Field>
        <Field label="Move by (steps, + opens)">
          <NumberOp
            call={call}
            label="Bypass steps to move by"
            unit="± steps"
            action="Move"
            step={1}
            integer
            isDisabled={locked}
            title={motionOffTitle}
            min={maxSteps != null ? -maxSteps : null}
            max={maxSteps}
            op={(c, steps) => c.bypass_move_by({ steps, wait: false })}
            clearAfterSend
            onReply={setReply}
          />
        </Field>
        <Field label={`Speed (rpm${maxRpm != null ? `, ≤ ${maxRpm}` : ""})`}>
          <NumberOp
            call={call}
            label="Bypass speed in rpm"
            unit="rpm"
            action="Set"
            step={1}
            min={0.1}
            max={maxRpm}
            op={(c, rpm) => c.bypass_set_speed({ rpm })}
            onReply={setReply}
          />
        </Field>
        <Field label="Coils">
          <HStack spacing={1} justify="flex-end">
            {bypass.energized && (
              <Badge colorScheme="orange" variant="subtle" fontSize="0.65rem">
                energized
              </Badge>
            )}
            <OpButton
              call={call}
              title="Stop and power the coils off. The board also does this 1 s after every move."
              op={(c) => c.bypass_release()}
              onReply={setReply}
            >
              Release
            </OpButton>
          </HStack>
        </Field>

        <ReplyText reply={reply} />

        {(call.error || stopCall.error) && (
          <Text fontSize="xs" color="status.error">
            {stopCall.error ?? call.error}
          </Text>
        )}
      </VStack>
    </Section>
  );
};

export default BypassControls;
