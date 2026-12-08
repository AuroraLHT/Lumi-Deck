import { useEffect, useState } from "react";
import {
  Badge,
  Box,
  Button,
  HStack,
  Heading,
  Icon,
  Input,
  InputGroup,
  InputLeftElement,
  Link,
  Select,
  Spinner,
  Table,
  TableContainer,
  Tbody,
  Td,
  Text,
  Th,
  Thead,
  Tr,
  VStack,
  Wrap,
  WrapItem,
} from "@chakra-ui/react";
import { LuSearch } from "react-icons/lu";

import { GrowthInfo, GrowthLayerInfo, GrowthTrainInfo } from "../../generated/lumi";
import { useGrowth, useGrowths } from "../../hooks/useHistory";
import { formatDuration, formatTime } from "./history";

export interface GrowthFilter {
  sampleId: number | null;
  kind: string | null;
  outcome: string | null;
  search: string;
}

const SEARCH_DEBOUNCE_MS = 300;

const OUTCOME_SCHEME: Record<string, string> = {
  running: "blue",
  ok: "green",
  failed: "red",
  cancelled: "orange",
  interrupted: "orange",
  migrated: "gray",
};

const num = (v: number | null | undefined, digits?: number) =>
  v == null ? "--" : digits === undefined ? String(v) : v.toFixed(digits);

const torr = (v: number | null | undefined) => (v == null ? "--" : v.toExponential(1));

/** "620 (618–623)": the value at the first fire, and its spread over the layer when it moved. */
const withSpread = (
  v: number | null | undefined,
  lo: number | null | undefined,
  hi: number | null | undefined,
  f: (x: number | null | undefined) => string
) => (lo != null && hi != null && hi !== lo ? `${f(v)} (${f(lo)}–${f(hi)})` : f(v));

const fromTo = (a: number | null | undefined, b: number | null | undefined, f: (x: number | null | undefined) => string) =>
  a != null && b != null && a !== b ? `${f(a)} → ${f(b)}` : f(a ?? b);

const growthTitle = (g: GrowthInfo) =>
  g.sequence_name
    ? `${g.sequence_name}${g.sequence_version != null ? ` v${g.sequence_version}` : ""}`
    : g.layers?.length
    ? g.layers.map((l) => l.material ?? l.target_id ?? "?").join(" / ")
    : `Growth ${g.growth_id}`;

/**
 * Growth records, newest first. A growth is a sequence run, the depositions on
 * one sample (across recordings, until the sample is finished, another is used
 * or 12 h pass with no fire), or manual fires.
 */
export const GrowthList = ({
  filter,
  onFilter,
  selected,
  onSelect,
}: {
  filter: GrowthFilter;
  onFilter: (next: GrowthFilter) => void;
  selected: number | null;
  onSelect: (growthId: number) => void;
}) => {
  const [search, setSearch] = useState(filter.search);
  useEffect(() => {
    if (search === filter.search) return;
    const timer = setTimeout(() => onFilter({ ...filter, search }), SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [search, filter, onFilter]);

  const growths = useGrowths({
    sample_id: filter.sampleId,
    kind: filter.kind,
    outcome: filter.outcome,
    search: filter.search || null,
  });
  const list = growths.data?.growths ?? [];
  const page = growths.data?.page;

  return (
    <VStack align="stretch" spacing={2} h="100%" minH={0}>
      <InputGroup size="sm">
        <InputLeftElement pointerEvents="none">
          <Icon as={LuSearch} color="text.muted" />
        </InputLeftElement>
        <Input
          placeholder="Search growths"
          aria-label="Search growths"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          borderRadius="md"
        />
      </InputGroup>
      <HStack spacing={2}>
        <Select
          size="sm"
          aria-label="Kind"
          value={filter.kind ?? ""}
          onChange={(e) => onFilter({ ...filter, kind: e.target.value || null })}
          borderRadius="md"
        >
          <option value="">Any kind</option>
          <option value="sequence">Sequence</option>
          <option value="deposition">Deposition</option>
          <option value="manual">Manual</option>
        </Select>
        <Select
          size="sm"
          aria-label="Outcome"
          value={filter.outcome ?? ""}
          onChange={(e) => onFilter({ ...filter, outcome: e.target.value || null })}
          borderRadius="md"
        >
          <option value="">Any outcome</option>
          {Object.keys(OUTCOME_SCHEME).map((o) => (
            <option key={o} value={o}>
              {o}
            </option>
          ))}
        </Select>
      </HStack>
      {filter.sampleId !== null && (
        <HStack spacing={2} fontSize="xs">
          <Badge variant="subtle" colorScheme="blue" textTransform="none">
            Sample {filter.sampleId}
          </Badge>
          <Button size="xs" variant="link" onClick={() => onFilter({ ...filter, sampleId: null })}>
            all samples
          </Button>
        </HStack>
      )}

      <Box flex={1} minH={0} overflowY="auto" mx={-1} px={1}>
        {!growths.nodeUp ? (
          <Text fontSize="sm" color="text.muted" py={4}>
            The experiment node is not running, so growth.db cannot be read.
          </Text>
        ) : growths.isPending ? (
          <HStack py={4} color="text.muted">
            <Spinner size="sm" />
            <Text fontSize="sm">Loading growths…</Text>
          </HStack>
        ) : growths.isError ? (
          <Text fontSize="sm" color="status.error" py={4}>
            {growths.error.message}
          </Text>
        ) : list.length === 0 ? (
          <Text fontSize="sm" color="text.muted" py={4}>
            No growths match.
          </Text>
        ) : (
          <VStack align="stretch" spacing={0.5}>
            {list.map((g) => (
              <Button
                key={g.growth_id}
                variant="ghost"
                size="sm"
                h="auto"
                py={1.5}
                px={2}
                display="block"
                textAlign="left"
                fontWeight="500"
                isActive={g.growth_id === selected}
                aria-current={g.growth_id === selected ? "true" : undefined}
                _active={{ bg: "accent.subtle", color: "accent.solid" }}
                onClick={() => onSelect(g.growth_id)}
              >
                <HStack spacing={1.5} minW={0}>
                  <Text as="span" noOfLines={1} flex={1} minW={0} title={growthTitle(g)}>
                    {growthTitle(g)}
                  </Text>
                  {g.is_dryrun && (
                    <Badge variant="outline" fontSize="0.55rem">
                      dry
                    </Badge>
                  )}
                  <Badge colorScheme={OUTCOME_SCHEME[g.outcome ?? ""] ?? "gray"} fontSize="0.55rem">
                    {g.outcome}
                  </Badge>
                </HStack>
                <Text fontSize="xs" color="text.muted" fontWeight="400" noOfLines={1}>
                  {`#${g.growth_id} · ${g.kind ?? ""} · ${formatTime(g.started_at)}`}
                  {g.sample_id != null && ` · sample ${g.sample_id}`}
                  {g.total_pulses ? ` · ${g.total_pulses.toLocaleString()} pulses` : ""}
                  {/* The list carries the count only; the trains come with get_growth. */}
                  {g.n_trains ? ` · ${g.n_trains} train${g.n_trains === 1 ? "" : "s"}` : ""}
                </Text>
              </Button>
            ))}
            {page?.has_more && (
              <Text fontSize="xs" color="text.muted" px={2}>
                Showing {list.length} of {page.total}. Narrow the search to see the rest.
              </Text>
            )}
          </VStack>
        )}
      </Box>
    </VStack>
  );
};

const LayersTable = ({ layers }: { layers: GrowthLayerInfo[] }) => (
  <TableContainer>
    <Table size="sm">
      <Thead>
        <Tr>
          <Th isNumeric>#</Th>
          <Th>Material</Th>
          <Th isNumeric>Pulses</Th>
          <Th isNumeric>Rate (Hz)</Th>
          <Th isNumeric>Meter / source (mJ)</Th>
          <Th isNumeric>Temp (°C)</Th>
          <Th isNumeric>Pressure (Torr)</Th>
          <Th isNumeric>Angle (°)</Th>
          <Th isNumeric>Mask (mm)</Th>
          <Th>Started</Th>
        </Tr>
      </Thead>
      <Tbody>
        {layers.map((l) => (
          <Tr key={l.layer_id}>
            <Td isNumeric>{l.seq ?? "--"}</Td>
            <Td title={l.legacy_experiment_id != null ? `Also experiment ${l.legacy_experiment_id}` : undefined}>
              {l.material ?? "--"}
              {l.target_id && (
                <Text as="span" color="text.muted">
                  {" "}
                  ({l.target_id})
                </Text>
              )}
            </Td>
            <Td isNumeric>{l.num_pulse?.toLocaleString() ?? "--"}</Td>
            <Td isNumeric>{num(l.rate_hz)}</Td>
            <Td isNumeric>
              {num(l.meter_mj, 1)} / {num(l.source_mj, 0)}
            </Td>
            <Td isNumeric>{withSpread(l.temperature, l.temperature_min, l.temperature_max, (x) => num(x, 0))}</Td>
            <Td isNumeric>{withSpread(l.pressure, l.pressure_min, l.pressure_max, torr)}</Td>
            <Td isNumeric>{num(l.sample_angle, 1)}</Td>
            <Td isNumeric>{num(l.mask_position, 2)}</Td>
            <Td>{formatTime(l.started_at, false)}</Td>
          </Tr>
        ))}
      </Tbody>
    </Table>
  </TableContainer>
);

const TrainsTable = ({ trains, layers }: { trains: GrowthTrainInfo[]; layers: GrowthLayerInfo[] }) => {
  const layerSeq = new Map(layers.map((l) => [l.layer_id, l.seq]));
  return (
    <TableContainer>
      <Table size="sm">
        <Thead>
          <Tr>
            <Th isNumeric>#</Th>
            <Th>Kind</Th>
            <Th isNumeric>Layer</Th>
            <Th>Material</Th>
            <Th isNumeric>Fired / asked</Th>
            <Th isNumeric>Rate (Hz)</Th>
            <Th isNumeric>Angle (°)</Th>
            <Th isNumeric>Mask (mm)</Th>
            <Th isNumeric>Temp (°C)</Th>
            <Th isNumeric>Pressure (Torr)</Th>
            <Th isNumeric>Duration</Th>
          </Tr>
        </Thead>
        <Tbody>
          {trains.map((t) => (
            <Tr key={t.train_id} color={t.kind === "preablation" ? "text.muted" : undefined}>
              <Td isNumeric>{t.seq ?? "--"}</Td>
              <Td>{t.kind ?? "--"}</Td>
              <Td isNumeric>{t.layer_id != null ? layerSeq.get(t.layer_id) ?? "--" : "--"}</Td>
              <Td>
                {t.material ?? "--"}
                {t.target_id && (
                  <Text as="span" color="text.muted">
                    {" "}
                    ({t.target_id})
                  </Text>
                )}
              </Td>
              <Td isNumeric>
                {(t.pulses_fired ?? 0).toLocaleString()} / {t.pulses_requested?.toLocaleString() ?? "--"}
              </Td>
              <Td isNumeric>{num(t.rate_hz)}</Td>
              <Td isNumeric>{num(t.sample_angle, 1)}</Td>
              <Td isNumeric>{fromTo(t.mask_start, t.mask_end, (x) => num(x, 2))}</Td>
              <Td isNumeric>{fromTo(t.temperature_start, t.temperature_end, (x) => num(x, 0))}</Td>
              <Td isNumeric>{fromTo(t.pressure_start, t.pressure_end, torr)}</Td>
              <Td isNumeric>
                {t.started_at != null && t.ended_at != null ? formatDuration(t.ended_at - t.started_at) : "--"}
              </Td>
            </Tr>
          ))}
        </Tbody>
      </Table>
    </TableContainer>
  );
};

/** One growth: what was asked, its layers bottom-up, every fire, and the recordings that saw it. */
export const GrowthDetail = ({
  growthId,
  onOpenSample,
  onOpenRecording,
}: {
  growthId: number;
  onOpenSample: (sampleId: number) => void;
  onOpenRecording: (name: string) => void;
}) => {
  const growth = useGrowth(growthId);
  if (growth.isPending && growth.nodeUp)
    return (
      <HStack p={6} color="text.muted">
        <Spinner size="sm" />
        <Text fontSize="sm">Loading growth…</Text>
      </HStack>
    );
  const g = growth.data;
  if (!g)
    return (
      <Text p={6} fontSize="sm" color={growth.isError ? "status.error" : "text.muted"}>
        {growth.isError ? growth.error.message : !growth.nodeUp ? "The experiment node is not running." : `No growth ${growthId}.`}
      </Text>
    );

  const layers = g.layers ?? [];
  const trains = g.trains ?? [];
  const facts = [
    g.kind,
    g.started_at != null && `${formatTime(g.started_at)}${g.ended_at != null ? ` · ${formatDuration(g.ended_at - g.started_at)}` : ""}`,
    g.total_pulses ? `${g.total_pulses.toLocaleString()} pulses` : null,
    g.pyrometer_emissivity != null && `emissivity ${g.pyrometer_emissivity}`,
    g.laser_meter_ratio != null && `meter ratio ${g.laser_meter_ratio.toFixed(3)}`,
    g.laser_source_mj != null && `source ${g.laser_source_mj.toFixed(0)} mJ`,
    g.sample_zero != null && `sample zero ${g.sample_zero.toFixed(2)}°`,
    g.actor,
  ].filter(Boolean);

  return (
    <VStack align="stretch" spacing={5} px={4} py={3}>
      <Box>
        <HStack spacing={3} flexWrap="wrap" rowGap={1}>
          <Heading size="md">{growthTitle(g)}</Heading>
          <Badge colorScheme={OUTCOME_SCHEME[g.outcome ?? ""] ?? "gray"}>{g.outcome}</Badge>
          {g.is_dryrun && <Badge variant="outline">dry run</Badge>}
          {g.no_sample && <Badge variant="outline">no sample</Badge>}
        </HStack>
        <Text fontSize="sm" color="text.secondary" mt={0.5}>
          #{g.growth_id} · {facts.join(" · ")}
        </Text>
        {g.sample_id != null && (
          <Link fontSize="sm" color="accent.solid" onClick={() => onOpenSample(g.sample_id!)}>
            Sample {g.sample_id}
            {g.pixel_index != null && ` (position ${g.pixel_index})`}
          </Link>
        )}
        {g.message && (
          <Text fontSize="sm" color={g.outcome === "failed" ? "status.error" : "text.muted"} mt={1}>
            {g.message}
          </Text>
        )}
        {g.notes && (
          <Text fontSize="sm" mt={1} whiteSpace="pre-wrap">
            {g.notes}
          </Text>
        )}
      </Box>

      <Box>
        <Heading size="sm" mb={2}>
          Layers (bottom-up)
        </Heading>
        {layers.length ? (
          <LayersTable layers={layers} />
        ) : (
          <Text fontSize="sm" color="text.muted">
            No layers.
          </Text>
        )}
      </Box>

      {trains.length > 0 && (
        <Box>
          <Heading size="sm" mb={2}>
            Trains
          </Heading>
          <TrainsTable trains={trains} layers={layers} />
        </Box>
      )}

      <Box>
        <Heading size="sm" mb={2}>
          Recordings
        </Heading>
        {g.recordings?.length ? (
          <Wrap spacing={2}>
            {g.recordings.map((name) => (
              <WrapItem key={name}>
                <Button size="xs" variant="outline" onClick={() => onOpenRecording(name)}>
                  {name}
                </Button>
              </WrapItem>
            ))}
          </Wrap>
        ) : (
          <Text fontSize="sm" color="text.muted">
            None recorded.
          </Text>
        )}
      </Box>
    </VStack>
  );
};
