import "server-only";
import * as reviews from "../reviews/actions";
import * as requests from "../requests/actions";
import * as disputes from "../disputes/actions";
import * as trust from "./actions";
export const trustActions = { ...reviews, ...requests, ...disputes, ...trust };
