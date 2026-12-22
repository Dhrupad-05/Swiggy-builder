# H3 resolution study

Measured using h3-js and the 54 source-listed hostel entries. Area is for the first QC pin. H3 cells vary in size.

| Resolution | Approx. cell area in m² | Occupied cells | Use |
|---|---:|---:|---|
| 7 | 5,656,103 | 3 | Nearby candidates |
| 8 | 807,947 | 7 | Clusters |
| 9 | 115,429 | 17 | Demand display |
| 10 | 16,490 | 35 | Hostel area |
| 11 | 2,356 | 46 | Pickup surroundings |

The map selector switches scales. The grid shows a bounded disk around the centre. Direct point indexing at a coarser level can differ from a logical H3 parent. Tests cover this case. Store all five direct indexes, then use actual distance and polygons to make geographic decisions. No H3 relationship implies walkability.

Demand is the sum of voluntary outside-purchase flags for the month, with at least five distinct consenting accounts per cell. It is neither platform volume nor a forecast. Five accounts are not necessarily five different people. Do not publish this pilot layer.
