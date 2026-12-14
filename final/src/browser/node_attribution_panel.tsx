import React, { useEffect, useState } from "react";
import {
  ATTRIBUTION_UNAVAILABLE,
  attributionFact,
  attributionLine,
  attributionUrl,
  type AttributionFactView,
} from "./node_attribution_view";

interface AttributionState {
  lastEdit: AttributionFactView | null;
  created: AttributionFactView | null;
}

const EMPTY: AttributionState = { lastEdit: null, created: null };

export function NodeAttributionPanel({
  mapId,
  nodeId,
  savedAt,
}: {
  mapId: string;
  nodeId: string;
  savedAt: string;
}): React.ReactElement | null {
  const [state, setState] = useState<AttributionState>(EMPTY);
  useEffect(() => {
    if (mapId === "" || nodeId === "") {
      setState(EMPTY);
      return undefined;
    }
    const ac = new AbortController();
    fetch(attributionUrl(mapId, nodeId), { signal: ac.signal })
      .then(async (response) => {
        if (!response.ok) return EMPTY;
        const body = await response.json() as { lastEdit?: unknown; created?: unknown };
        return { lastEdit: attributionFact(body.lastEdit), created: attributionFact(body.created) };
      })
      .then((next) => {
        if (!ac.signal.aborted) setState(next);
      })
      .catch(() => {
        if (!ac.signal.aborted) setState(EMPTY);
      });
    return () => ac.abort();
  }, [mapId, nodeId, savedAt]);

  if (nodeId === "") return null;
  const hidden = [mapId, nodeId];
  return (
    <section className="wb-attribution" data-testid="node-attribution" aria-label="Node attribution">
      <div><span>Last edited</span><strong>{state.lastEdit ? attributionLine(state.lastEdit, hidden) : ATTRIBUTION_UNAVAILABLE}</strong></div>
      <div><span>Created</span><strong>{state.created ? attributionLine(state.created, hidden) : ATTRIBUTION_UNAVAILABLE}</strong></div>
    </section>
  );
}
