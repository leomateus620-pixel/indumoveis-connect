import survey from "./axis.json";
import {
  projectReferenceCoordinate,
  projectReferenceNode,
  REFERENCE_UNITS_PER_METRE as K,
} from "../urbanReference";
import type { Point } from "../data/territory";
import { preview } from "./session";

const path = preview
  ? [
      ...survey.approach.map(projectReferenceCoordinate),
      ...["7776485906", "7776485898", "8787950866", "2470629442"].map(projectReferenceNode),
    ]
  : [];
// Expand just the targets and far limits. The commercial fit keeps its own regions.
export const corridor = path.slice(1).map(([x, z], i): Point[] => {
  const [a, b] = path[i],
    theta = Math.atan2(z - b, x - a),
    c = K * Math.cos(theta),
    s = K * Math.sin(theta);
  return [
    [a - 6 * c - 55 * s, b - 6 * s + 55 * c],
    [a - 6 * c + 55 * s, b - 6 * s - 55 * c],
    [x + 6 * c + 55 * s, z + 6 * s - 55 * c],
    [x + 6 * c - 55 * s, z + 6 * s + 55 * c],
  ];
});
