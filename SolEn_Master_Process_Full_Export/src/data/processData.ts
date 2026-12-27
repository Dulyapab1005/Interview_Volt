import {
  ProcessNode,
  ProcessEdge,
  Swimlane,
  Scenario,
  SectionId,
} from '../types';
import {
  SECTIONS_CONFIG,
  RESIDENTIAL_SECTIONS_CONFIG,
  ALL_MODE_SECTIONS_CONFIG,
  getSectionsConfigByMode,
  findSectionMetaById,
} from './sectionsConfig';
import {
  SECTION_1_NODES,
  SECTION_1_EDGES,
  SECTION_1_SWIMLANES,
  SECTION_1_SCENARIOS,
} from './section1Data';
import {
  RES_SECTION_1_NODES,
  RES_SECTION_1_EDGES,
  RES_SECTION_1_SWIMLANES,
  RES_SECTION_1_SCENARIOS,
} from './resSection1Data';
import {
  SECTION_2_NODES,
  SECTION_2_EDGES,
  SECTION_2_SWIMLANES,
  SECTION_2_SCENARIOS,
} from './section2Data';
import {
  RES_SECTION_2_NODES,
  RES_SECTION_2_EDGES,
  RES_SECTION_2_SWIMLANES,
  RES_SECTION_2_SCENARIOS,
} from './resSection2Data';
import {
  SECTION_3_NODES,
  SECTION_3_EDGES,
  SECTION_3_SWIMLANES,
  SECTION_3_SCENARIOS,
} from './section3Data';
import {
  RES_SECTION_3_NODES,
  RES_SECTION_3_EDGES,
  RES_SECTION_3_SWIMLANES,
  RES_SECTION_3_SCENARIOS,
} from './resSection3Data';
import {
  SECTION_4_NODES,
  SECTION_4_EDGES,
  SECTION_4_SWIMLANES,
  SECTION_4_SCENARIOS,
} from './section4Data';
import {
  RES_SECTION_4_NODES,
  RES_SECTION_4_EDGES,
  RES_SECTION_4_SWIMLANES,
  RES_SECTION_4_SCENARIOS,
} from './resSection4Data';
import {
  SECTION_5_NODES,
  SECTION_5_EDGES,
  SECTION_5_SWIMLANES,
  SECTION_5_SCENARIOS,
} from './section5Data';
import {
  RES_SECTION_5_NODES,
  RES_SECTION_5_EDGES,
  RES_SECTION_5_SWIMLANES,
  RES_SECTION_5_SCENARIOS,
} from './resSection5Data';
import {
  SECTION_6_NODES,
  SECTION_6_EDGES,
  SECTION_6_SWIMLANES,
  SECTION_6_SCENARIOS,
} from './section6Data';
import {
  RES_SECTION_6_NODES,
  RES_SECTION_6_EDGES,
  RES_SECTION_6_SWIMLANES,
  RES_SECTION_6_SCENARIOS,
} from './resSection6Data';

export {
  SECTIONS_CONFIG,
  RESIDENTIAL_SECTIONS_CONFIG,
  ALL_MODE_SECTIONS_CONFIG,
  getSectionsConfigByMode,
  findSectionMetaById,
} from './sectionsConfig';
export {
  SECTION_1_NODES,
  SECTION_1_EDGES,
  SECTION_1_SWIMLANES,
  SECTION_1_SCENARIOS,
} from './section1Data';
export {
  SECTION_2_NODES,
  SECTION_2_EDGES,
  SECTION_2_SWIMLANES,
  SECTION_2_SCENARIOS,
} from './section2Data';
export {
  SECTION_3_NODES,
  SECTION_3_EDGES,
  SECTION_3_SWIMLANES,
  SECTION_3_SCENARIOS,
} from './section3Data';
export {
  SECTION_4_NODES,
  SECTION_4_EDGES,
  SECTION_4_SWIMLANES,
  SECTION_4_SCENARIOS,
} from './section4Data';
export {
  SECTION_5_NODES,
  SECTION_5_EDGES,
  SECTION_5_SWIMLANES,
  SECTION_5_SCENARIOS,
} from './section5Data';
export {
  SECTION_6_NODES,
  SECTION_6_EDGES,
  SECTION_6_SWIMLANES,
  SECTION_6_SCENARIOS,
} from './section6Data';

// Default export / Section 1 alias for backward compatibility
export const PROCESS_NODES: ProcessNode[] = SECTION_1_NODES;
export const PROCESS_EDGES: ProcessEdge[] = SECTION_1_EDGES;
export const SWIMLANES: Swimlane[] = SECTION_1_SWIMLANES;
export const SCENARIOS: Scenario[] = SECTION_1_SCENARIOS;

export interface SectionDataBundle {
  nodes: ProcessNode[];
  edges: ProcessEdge[];
  swimlanes: Swimlane[];
  scenarios: Scenario[];
}

export function getSectionInitialData(sectionId: SectionId): SectionDataBundle {
  switch (sectionId) {
    case 'res-section-6':
      return {
        nodes: RES_SECTION_6_NODES,
        edges: RES_SECTION_6_EDGES,
        swimlanes: RES_SECTION_6_SWIMLANES,
        scenarios: RES_SECTION_6_SCENARIOS,
      };
    case 'res-section-5':
      return {
        nodes: RES_SECTION_5_NODES,
        edges: RES_SECTION_5_EDGES,
        swimlanes: RES_SECTION_5_SWIMLANES,
        scenarios: RES_SECTION_5_SCENARIOS,
      };
    case 'res-section-4':
      return {
        nodes: RES_SECTION_4_NODES,
        edges: RES_SECTION_4_EDGES,
        swimlanes: RES_SECTION_4_SWIMLANES,
        scenarios: RES_SECTION_4_SCENARIOS,
      };
    case 'res-section-3':
      return {
        nodes: RES_SECTION_3_NODES,
        edges: RES_SECTION_3_EDGES,
        swimlanes: RES_SECTION_3_SWIMLANES,
        scenarios: RES_SECTION_3_SCENARIOS,
      };
    case 'res-section-2':
      return {
        nodes: RES_SECTION_2_NODES,
        edges: RES_SECTION_2_EDGES,
        swimlanes: RES_SECTION_2_SWIMLANES,
        scenarios: RES_SECTION_2_SCENARIOS,
      };
    case 'res-section-1':
      return {
        nodes: RES_SECTION_1_NODES,
        edges: RES_SECTION_1_EDGES,
        swimlanes: RES_SECTION_1_SWIMLANES,
        scenarios: RES_SECTION_1_SCENARIOS,
      };
    case 'section-6':
      return {
        nodes: SECTION_6_NODES,
        edges: SECTION_6_EDGES,
        swimlanes: SECTION_6_SWIMLANES,
        scenarios: SECTION_6_SCENARIOS,
      };
    case 'section-5':
      return {
        nodes: SECTION_5_NODES,
        edges: SECTION_5_EDGES,
        swimlanes: SECTION_5_SWIMLANES,
        scenarios: SECTION_5_SCENARIOS,
      };
    case 'section-4':
      return {
        nodes: SECTION_4_NODES,
        edges: SECTION_4_EDGES,
        swimlanes: SECTION_4_SWIMLANES,
        scenarios: SECTION_4_SCENARIOS,
      };
    case 'section-3':
      return {
        nodes: SECTION_3_NODES,
        edges: SECTION_3_EDGES,
        swimlanes: SECTION_3_SWIMLANES,
        scenarios: SECTION_3_SCENARIOS,
      };
    case 'section-2':
      return {
        nodes: SECTION_2_NODES,
        edges: SECTION_2_EDGES,
        swimlanes: SECTION_2_SWIMLANES,
        scenarios: SECTION_2_SCENARIOS,
      };
    case 'section-1':
    default:
      return {
        nodes: SECTION_1_NODES,
        edges: SECTION_1_EDGES,
        swimlanes: SECTION_1_SWIMLANES,
        scenarios: SECTION_1_SCENARIOS,
      };
  }
}
