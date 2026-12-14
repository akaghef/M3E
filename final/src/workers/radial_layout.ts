import { settleRadialLayout, type RadialInput } from "../shared/radial_layout";

self.onmessage = (event: MessageEvent<RadialInput>) => self.postMessage(settleRadialLayout(event.data));
