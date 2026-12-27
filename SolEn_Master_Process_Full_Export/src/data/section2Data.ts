import { ProcessNode, ProcessEdge, Swimlane, Scenario } from '../types';

export const SECTION_2_SWIMLANES: Swimlane[] = [
  {
    "height": 666,
    "color": "#0284c7",
    "description": "วิศวกรฝ่ายขายและผู้จัดการฝ่ายขาย รับข้อมูล Site Survey ขอ/รับ TOR & Spec จัดทำและอนุมัติใบเสนอราคา ส่ง Proposal พร้อม SLD/Layout และทำสัญญา",
    "accentColor": "#0369a1",
    "textColor": "#0369a1",
    "role": "Sales Engineer / Sales Manager",
    "borderColor": "#bae6fd",
    "id": "sales",
    "bgColor": "#f0f9ff",
    "nameEn": "Sales Engineer / Sales Manager",
    "iconName": "Briefcase",
    "name": "Sales Engineer / Sales Manager",
    "y": 0
  },
  {
    "bgColor": "#fffbeb",
    "id": "engineering",
    "color": "#d97706",
    "name": "Project Engineer",
    "borderColor": "#fde68a",
    "accentColor": "#b45309",
    "height": 520,
    "description": "วิศวกรโครงการ จัดทำ BOQ & Layout (รวม SLD Revision สำหรับ C&I) ตรวจสอบความสอดคล้อง ประเมินผลกระทบการเปลี่ยน Scope และแก้ไข BOQ/Quotation/SLD",
    "textColor": "#b45309",
    "iconName": "Cpu",
    "nameEn": "Project Engineer",
    "y": 666,
    "role": "Project Engineer"
  }
];

export const SECTION_2_NODES: ProcessNode[] = [
  {
    "x": 60,
    "code": "2.01",
    "description": "รับข้อมูลการสำรวจหน้างานเข้าสู่ระบบ (ต่อจาก Section 1) เพื่อดำเนินการขอ/รับ TOR และตรวจสอบเงื่อนไข Standard Package",
    "crossSectionLink": {
      "targetNodeId": "node-1-23",
      "description": "รับช่วงต่อมาจากขั้นตอน 1.23 ส่งข้อมูล Site Survey เข้าระบบ",
      "direction": "backward",
      "label": "← ย้อนกลับไป Section 1 (ขั้นตอน 1.23)",
      "targetSection": "section-1"
    },
    "gridY": 2,
    "sectionId": "section-2",
    "y": 235,
    "outputs": [
      "ข้อมูลสำหรับการขอ TOR/Spec และการตรวจสอบ Standard Package"
    ],
    "upstreamIds": [],
    "downstreamIds": [
      "node-2-2a",
      "node-2-2"
    ],
    "height": 100,
    "tools": [
      "Pancake CRM",
      "Smart Catalog"
    ],
    "inputs": [
      "ข้อมูล Site Survey จาก Section 1"
    ],
    "id": "node-2-1",
    "titleEn": "Site Survey Data Received into System (from Section 1)",
    "businessRules": [
      "เชื่อมโยงต่อจากขั้นตอนส่งข้อมูล Site Survey ใน Section 1"
    ],
    "swimlaneId": "sales",
    "type": "start",
    "gridX": 1,
    "title": "ข้อมูล Site Survey เข้าระบบ (ต่อจาก Section 1)",
    "width": 210
  },
  {
    "titleEn": "Request / Receive TOR and Technical Specification from Customer",
    "upstreamIds": [
      "node-2-1"
    ],
    "height": 158,
    "businessRules": [
      "รวบรวมข้อกำหนดทางเทคนิคและเงื่อนไขเฉพาะของ Site ให้ครบถ้วน"
    ],
    "inputs": [
      "ข้อมูลโครงการจากลูกค้า"
    ],
    "description": "ขอและรับเอกสาร TOR และ Technical Specification จากลูกค้า เช่น Equipment Requirement, Brand/Approved Vendor, Technical Standard, Scope และเงื่อนไขเฉพาะของ Site",
    "gridX": 2,
    "code": "2.02",
    "width": 250,
    "title": "ขอ / รับ TOR และ Technical Specification จากลูกค้า เช่น Equipment Requirement, Brand/Approved Vendor, Technical Standard, Scope และเงื่อนไขเฉพาะของ Site",
    "id": "node-2-2a",
    "sectionId": "section-2",
    "type": "process",
    "x": 360,
    "outputs": [
      "เอกสาร TOR และ Technical Specification"
    ],
    "tools": [
      "Pancake CRM",
      "LINE OA",
      "Email"
    ],
    "gridY": 1,
    "swimlaneId": "sales",
    "y": 45,
    "downstreamIds": [
      "node-2-2b"
    ]
  },
  {
    "y": 55,
    "swimlaneId": "sales",
    "id": "node-2-2b",
    "sectionId": "section-2",
    "titleEn": "Is TOR / Spec Complete and Clear for BOQ Preparation?",
    "businessRules": [
      "ใช่: ส่งต่อแจ้ง Project Engineer จัดทำ BOQ & Layout",
      "ไม่: ระบุรายการที่ขาดและประสานงานลูกค้าเพื่อรับข้อมูลเพิ่ม"
    ],
    "gridX": 3,
    "type": "decision",
    "x": 700,
    "title": "TOR / Spec ครบและชัดเจนสำหรับจัดทำ BOQ หรือไม่?",
    "width": 220,
    "outputs": [
      "ใช่ -> แจ้ง Project Engineer ใน Channel \"SolEn_Project Proposal\" ให้จัดทำ BOQ & Layout",
      "ไม่ -> ระบุ Missing / Clarification และประสานลูกค้าจนกว่าจะครบ"
    ],
    "code": "2.03",
    "downstreamIds": [
      "node-2-2c",
      "node-2-3"
    ],
    "upstreamIds": [
      "node-2-2a"
    ],
    "height": 109,
    "inputs": [
      "เอกสาร TOR / Technical Specification"
    ],
    "gridY": 1,
    "description": "ตรวจสอบว่า TOR และ Technical Specification ครบถ้วนและชัดเจนสำหรับการจัดทำ BOQ หรือไม่",
    "tools": [
      "Pancake CRM"
    ]
  },
  {
    "gridY": 1,
    "titleEn": "Identify Missing / Clarification -> Coordinate with Customer -> Re-verify until Complete",
    "x": 1020,
    "tools": [
      "Pancake CRM",
      "LINE OA"
    ],
    "businessRules": [
      "ตรวจใหม่จนกว่าข้อมูลจะครบถ้วนก่อนแจ้ง Project Engineer"
    ],
    "y": 50,
    "type": "process",
    "upstreamIds": [
      "node-2-2b"
    ],
    "sectionId": "section-2",
    "inputs": [
      "รายการ Missing / Clarification"
    ],
    "height": 125,
    "width": 230,
    "title": "ระบุ Missing / Clarification → Sales Engineer ประสานลูกค้า → รับข้อมูลเพิ่ม → ตรวจใหม่จนกว่าครบ",
    "code": "2.04",
    "gridX": 4,
    "description": "ระบุรายการข้อมูลที่ขาดหรือต้องชี้แจง (Missing / Clarification) ให้ Sales Engineer ประสานงานลูกค้าเพื่อรับข้อมูลเพิ่มและตรวจใหม่จนกว่าจะครบถ้วน",
    "outputs": [
      "ข้อมูล TOR / Spec ที่ครบถ้วนสมบูรณ์"
    ],
    "swimlaneId": "sales",
    "id": "node-2-2c",
    "downstreamIds": [
      "node-2-3",
      "node-2-6"
    ]
  },
  {
    "description": "ตรวจสอบว่าเป็นเคส Standard Package และ/หรือไม่มีรายการ Add-on ปรากฏในหน้าสุดท้ายของระบบ Smart Catalog หรือไม่",
    "y": 225,
    "inputs": [
      "ข้อมูล Site Survey",
      "ผลลัพธ์จากระบบ Smart Catalog"
    ],
    "outputs": [
      "ใช่ -> จัดทำใบเสนอราคาให้ Sales Manager อนุมัติ",
      "ไม่ใช่ -> แจ้ง Project Engineer ใน Channel \"SolEn_Project Proposal\" ให้จัดทำ BOQ & Layout"
    ],
    "height": 126,
    "width": 250,
    "title": "เป็นเคส Standard Package และ/หรือไม่มีรายการ Add-on ปรากฏในหน้าสุดท้ายของระบบ Smart Catalog?",
    "code": "2.05",
    "gridX": 2,
    "upstreamIds": [
      "node-2-1"
    ],
    "businessRules": [
      "ใช่: จัดทำใบเสนอราคาให้ Sales Manager อนุมัติได้ทันที",
      "ไม่ใช่: แจ้ง Project Engineer ให้จัดทำ BOQ & Layout"
    ],
    "x": 360,
    "downstreamIds": [
      "node-2-6",
      "node-2-3"
    ],
    "gridY": 2,
    "tools": [
      "Smart Catalog"
    ],
    "id": "node-2-2",
    "type": "decision",
    "titleEn": "Is it a Standard Package and/or No Add-on on the Last Page of Smart Catalog?",
    "sectionId": "section-2",
    "swimlaneId": "sales"
  },
  {
    "id": "node-2-3",
    "x": 365,
    "outputs": [
      "การแจ้งงานใน Channel \"SolEn_Project Proposal\""
    ],
    "downstreamIds": [
      "node-2-4"
    ],
    "tools": [
      "Channel: SolEn_Project Proposal"
    ],
    "inputs": [
      "ข้อมูล Site Survey",
      "TOR / Technical Specification ที่ครบถ้วน"
    ],
    "sectionId": "section-2",
    "height": 125,
    "code": "2.06",
    "y": 430,
    "gridY": 3,
    "type": "process",
    "upstreamIds": [
      "node-2-2b",
      "node-2-2c",
      "node-2-2"
    ],
    "swimlaneId": "sales",
    "width": 240,
    "title": "แจ้ง Project Engineer ใน Channel \"SolEn_Project Proposal\" ให้จัดทำ BOQ & Layout",
    "gridX": 2,
    "businessRules": [
      "แจ้งผ่าน Channel \"SolEn_Project Proposal\" พร้อมข้อมูลอ้างอิงครบถ้วน"
    ],
    "titleEn": "Notify Project Engineer in Channel \"SolEn_Project Proposal\" to Prepare BOQ & Layout",
    "description": "แจ้ง Project Engineer ใน Channel \"SolEn_Project Proposal\" เพื่อให้ดำเนินการจัดทำ BOQ & Layout"
  },
  {
    "description": "Project Engineer จัดทำ BOQ & Layout ภายใน 3 วันทำการ หลังได้รับข้อมูล Site Survey สำหรับ C&I ให้ Output รวม SLD Revision สำหรับ Customer Review และ BOQ/Layout ต้องอ้างอิง TOR/Spec Revision เดียวกัน",
    "businessRules": [
      "SLA ภายใน 3 วันทำการ หลังได้รับข้อมูล Site Survey",
      "สำหรับ C&I ให้ Output รวม SLD Revision สำหรับ Customer Review",
      "BOQ/Layout ต้องอ้างอิง TOR/Spec Revision เดียวกัน"
    ],
    "sla": "ภายใน 3 วันทำการ",
    "titleEn": "Project Engineer Prepares BOQ & Layout within 3 Business Days (including SLD Revision for C&I)",
    "code": "2.07",
    "id": "node-2-4",
    "swimlaneId": "engineering",
    "upstreamIds": [
      "node-2-3"
    ],
    "sectionId": "section-2",
    "title": "Project Engineer จัดทำ BOQ & Layout ภายใน 3 วันทำการ หลังได้รับข้อมูล Site Survey สำหรับ C&I ให้ Output รวม SLD Revision สำหรับ Customer Review และ BOQ/Layout ต้องอ้างอิง TOR/Spec Revision เดียวกัน",
    "width": 260,
    "gridX": 3,
    "x": 680,
    "downstreamIds": [
      "node-2-4a"
    ],
    "gridY": 4,
    "type": "process",
    "y": 721,
    "outputs": [
      "BOQ & Layout",
      "SLD Revision สำหรับ Customer Review"
    ],
    "tools": [
      "AutoCAD",
      "PVsyst",
      "BOQ Sheet"
    ],
    "inputs": [
      "ข้อมูล Site Survey",
      "TOR / Spec Revision"
    ],
    "height": 176
  },
  {
    "description": "ตรวจสอบว่า SLD, BOQ, Technical Scope และ Cost มีความสอดคล้องตรงกันหรือไม่",
    "type": "decision",
    "downstreamIds": [
      "node-2-4b",
      "node-2-5"
    ],
    "tools": [
      "BOQ Sheet",
      "AutoCAD"
    ],
    "upstreamIds": [
      "node-2-4"
    ],
    "titleEn": "Are SLD / BOQ / Technical Scope / Cost Consistent?",
    "gridY": 4,
    "businessRules": [
      "ใช่: แจ้ง Sales Engineer ใน Channel \"SolEn_Project Proposal\"",
      "ไม่: ปรับแบบ / BOQ / Cost และ Review ใหม่จนกว่าจะสอดคล้องกัน"
    ],
    "sectionId": "section-2",
    "y": 736,
    "outputs": [
      "ใช่ -> แจ้ง Sales Engineer ว่าจัดทำ BOQ & Layout เรียบร้อย",
      "ไม่ -> กลับ Project Engineer ปรับแบบ / BOQ / Cost → Review ใหม่จนกว่าจะสอดคล้องกัน"
    ],
    "id": "node-2-4a",
    "swimlaneId": "engineering",
    "x": 1030,
    "gridX": 4,
    "code": "2.08",
    "width": 220,
    "title": "SLD / BOQ / Technical Scope / Cost สอดคล้องกันหรือไม่?",
    "height": 109,
    "inputs": [
      "SLD",
      "BOQ",
      "Technical Scope",
      "Cost"
    ]
  },
  {
    "title": "กลับ Project Engineer ปรับแบบ / BOQ / Cost → Review ใหม่จนกว่าจะสอดคล้องกัน",
    "width": 230,
    "gridX": 5,
    "y": 736,
    "sectionId": "section-2",
    "inputs": [
      "จุดที่ไม่สอดคล้องระหว่าง SLD / BOQ / Technical Scope / Cost"
    ],
    "height": 125,
    "downstreamIds": [
      "node-2-5"
    ],
    "code": "2.09",
    "titleEn": "Return to Project Engineer to Revise Design / BOQ / Cost -> Re-review until Consistent",
    "x": 1380,
    "tools": [
      "AutoCAD",
      "BOQ Sheet"
    ],
    "businessRules": [
      "ต้อง Review ใหม่จนกว่าจะสอดคล้องกันก่อนแจ้ง Sales Engineer"
    ],
    "type": "process",
    "upstreamIds": [
      "node-2-4a"
    ],
    "gridY": 4,
    "outputs": [
      "แบบ / BOQ / Cost ที่ปรับแก้ไขและสอดคล้องกันแล้ว"
    ],
    "swimlaneId": "engineering",
    "id": "node-2-4b",
    "description": "ส่งกลับ Project Engineer เพื่อปรับแบบ / BOQ / Cost และทำการ Review ใหม่จนกว่าข้อมูลทั้งหมดจะสอดคล้องกัน"
  },
  {
    "downstreamIds": [
      "node-2-6"
    ],
    "y": 956,
    "titleEn": "Notify Sales Engineer that BOQ & Layout are Completed in Channel \"SolEn_Project Proposal\"",
    "swimlaneId": "engineering",
    "type": "process",
    "x": 1025,
    "gridY": 5,
    "tools": [
      "Channel: SolEn_Project Proposal"
    ],
    "sectionId": "section-2",
    "description": "แจ้ง Sales Engineer ว่าจัดทำ BOQ & Layout เรียบร้อยแล้ว ผ่านทาง Channel \"SolEn_Project Proposal\"",
    "code": "2.10",
    "id": "node-2-5",
    "businessRules": [
      "แจ้งใน Channel \"SolEn_Project Proposal\" เพื่อส่งต่อให้ Sales Engineer จัดทำใบเสนอราคา"
    ],
    "outputs": [
      "การแจ้งเตือนพร้อมไฟล์ BOQ & Layout ให้ Sales Engineer"
    ],
    "width": 230,
    "title": "แจ้ง Sales Engineer ว่าจัดทำ BOQ & Layout เรียบร้อย ใน Channel \"SolEn_Project Proposal\"",
    "upstreamIds": [
      "node-2-4a",
      "node-2-4b",
      "node-2-12",
      "node-2-13"
    ],
    "inputs": [
      "BOQ & Layout และ SLD ที่ตรวจสอบความสอดคล้องแล้ว"
    ],
    "gridX": 4,
    "height": 144
  },
  {
    "code": "2.11",
    "width": 210,
    "title": "จัดทำใบเสนอราคาให้ Sales Manager อนุมัติ",
    "upstreamIds": [
      "node-2-2",
      "node-2-5",
      "node-2-2c",
      "node-1794540965655-pz46"
    ],
    "gridX": 5,
    "inputs": [
      "ข้อมูล Standard Package หรือ BOQ & Layout จาก Project Engineer"
    ],
    "height": 127,
    "id": "node-2-6",
    "description": "จัดทำใบเสนอราคาและส่งให้ Sales Manager ตรวจสอบและอนุมัติ",
    "sectionId": "section-2",
    "titleEn": "Prepare Quotation for Sales Manager Approval",
    "businessRules": [
      "ต้องได้รับอนุมัติจาก Sales Manager ก่อนส่ง Proposal ให้ลูกค้า"
    ],
    "gridY": 2,
    "downstreamIds": [
      "node-1794473694997-o2r1"
    ],
    "swimlaneId": "sales",
    "tools": [
      "Pancake CRM",
      "Quotation System"
    ],
    "outputs": [
      "ใบเสนอราคาที่อนุมัติโดย Sales Manager"
    ],
    "y": 233,
    "type": "process",
    "x": 1162
  },
  {
    "downstreamIds": [
      "node-2-7a"
    ],
    "description": "ส่ง Proposal พร้อม SLD / Layout / Technical Scope ให้ลูกค้า Review และอัปเดต Status ในระบบ CRM",
    "code": "2.12",
    "sectionId": "section-2",
    "swimlaneId": "sales",
    "upstreamIds": [
      "node-1794473694997-o2r1",
      "node-1794539291964-p5ct"
    ],
    "gridY": 2,
    "titleEn": "Send Proposal with SLD / Layout / Technical Scope for Customer Review & Update CRM Status",
    "tools": [
      "Pancake CRM",
      "LINE OA",
      "Email"
    ],
    "id": "node-2-7",
    "outputs": [
      "ลูกค้าได้รับเอกสาร Proposalครบชุด",
      "อัปเดต Status ใน CRM"
    ],
    "x": 1829,
    "businessRules": [
      "แนบ SLD / Layout / Technical Scope ไปพร้อม Proposal และอัปเดตสถานะใน CRM"
    ],
    "type": "process",
    "gridX": 6,
    "y": 225,
    "height": 125,
    "inputs": [
      "Approved Proposal",
      "SLD / Layout / Technical Scope"
    ],
    "title": "ส่ง Proposal พร้อม SLD / Layout / Technical Scope ให้ลูกค้า Review และอัปเดต Status ใน CRM",
    "width": 230
  },
  {
    "y": 365,
    "inputs": [
      "Feedback จากการ Review ของลูกค้า"
    ],
    "outputs": [
      "ไม่ -> ลูกค้าตกลงติดตั้ง?",
      "ใช่ -> ประเมินผลกระทบต่อ SLD / BOQ / Cost / Quotation"
    ],
    "height": 109,
    "title": "มีการเปลี่ยน Scope / Equipment / SLD หลังเสนอราคาหรือไม่?",
    "width": 220,
    "code": "2.13",
    "gridX": 7,
    "swimlaneId": "sales",
    "x": 2093,
    "businessRules": [
      "ไม่: เข้าสู่การยืนยันว่าลูกค้าตกลงติดตั้งหรือไม่",
      "ใช่: ส่งให้ Project Engineer ประเมินผลกระทบต่อ SLD / BOQ / Cost / Quotation"
    ],
    "upstreamIds": [
      "node-2-7"
    ],
    "gridY": 3,
    "tools": [
      "Pancake CRM"
    ],
    "id": "node-2-7a",
    "downstreamIds": [
      "node-2-8",
      "node-2-11"
    ],
    "type": "decision",
    "titleEn": "Is there any Change in Scope / Equipment / SLD after Quotation?",
    "description": "ตรวจสอบว่าลูกค้าต้องการเปลี่ยน Scope / Equipment / SLD หลังจากเสนอราคาหรือไม่",
    "sectionId": "section-2"
  },
  {
    "gridY": 4,
    "x": 2086,
    "downstreamIds": [
      "node-2-12"
    ],
    "tools": [
      "BOQ Sheet",
      "AutoCAD"
    ],
    "titleEn": "Assess Impact on SLD / BOQ / Cost / Quotation",
    "y": 770,
    "type": "process",
    "swimlaneId": "engineering",
    "code": "2.14",
    "height": 108,
    "outputs": [
      "ผลการประเมินผลกระทบต่อราคา Scope และ Commercial Term"
    ],
    "sectionId": "section-2",
    "inputs": [
      "รายละเอียดการเปลี่ยน Scope / Equipment / SLD หรือ Comment จากลูกค้า"
    ],
    "gridX": 7,
    "description": "Project Engineer ประเมินผลกระทบจากการเปลี่ยนแปลงหรือ Comment ของลูกค้าต่อ SLD / BOQ / Cost / Quotation",
    "title": "ประเมินผลกระทบต่อ SLD / BOQ / Cost / Quotation",
    "width": 230,
    "id": "node-2-11",
    "businessRules": [
      "ประเมินผลกระทบครบทุกด้านทั้ง SLD, BOQ, Cost และ Quotation"
    ],
    "upstreamIds": [
      "node-2-7a",
      "node-2-16",
      "node-1794539291964-p5ct"
    ]
  },
  {
    "code": "2.15",
    "downstreamIds": [
      "node-2-13",
      "node-2-5"
    ],
    "upstreamIds": [
      "node-2-11"
    ],
    "gridX": 6,
    "title": "กระทบราคา / Scope / Commercial Term หรือไม่?",
    "width": 220,
    "sectionId": "section-2",
    "description": "ตรวจสอบว่าการแก้ไขส่งผลกระทบต่อราคา / Scope / Commercial Term หรือไม่",
    "height": 109,
    "inputs": [
      "ผลการประเมินผลกระทบ"
    ],
    "outputs": [
      "ใช่ -> แก้ BOQ + Quotation + SLD Revision → Internal Approval",
      "ไม่ -> แจ้ง Sales Engineer ว่าจัดทำ BOQ & Layout เรียบร้อย"
    ],
    "gridY": 5,
    "titleEn": "Does it Impact Price / Scope / Commercial Terms?",
    "y": 936,
    "tools": [
      "BOQ Sheet"
    ],
    "businessRules": [
      "ใช่: ต้องแก้ BOQ + Quotation + SLD Revision และขอ Internal Approval ใหม่",
      "ไม่: แจ้ง Sales Engineer ว่าจัดทำ BOQ & Layout เรียบร้อย"
    ],
    "swimlaneId": "engineering",
    "x": 1680,
    "id": "node-2-12",
    "type": "decision"
  },
  {
    "height": 127,
    "inputs": [
      "รายการแก้ไขที่กระทบราคา / Scope / Commercial Term"
    ],
    "downstreamIds": [
      "node-2-5"
    ],
    "tools": [
      "BOQ Sheet",
      "AutoCAD",
      "Approval System"
    ],
    "gridY": 5,
    "x": 2240,
    "type": "process",
    "outputs": [
      "BOQ + Quotation + SLD Revision ที่ผ่าน Internal Approval"
    ],
    "y": 936,
    "gridX": 8,
    "upstreamIds": [
      "node-2-12"
    ],
    "sectionId": "section-2",
    "width": 230,
    "title": "แก้ BOQ + Quotation + SLD Revision → Internal Approval",
    "titleEn": "Revise BOQ + Quotation + SLD Revision -> Internal Approval",
    "description": "ดำเนินการแก้ไข BOQ, Quotation และ SLD Revision พร้อมส่งขออนุมัติภายใน (Internal Approval) ก่อนแจ้งกลับ Sales Engineer",
    "id": "node-2-13",
    "code": "2.16",
    "businessRules": [
      "ต้องผ่าน Internal Approval ก่อนส่งกลับไปแจ้ง Sales Engineer"
    ],
    "swimlaneId": "engineering"
  },
  {
    "y": 65,
    "type": "decision",
    "inputs": [
      "ผลการพิจารณา Proposal ของลูกค้า"
    ],
    "height": 93,
    "sectionId": "section-2",
    "tools": [
      "Pancake CRM"
    ],
    "titleEn": "Customer Agrees to Install?",
    "x": 2240,
    "businessRules": [
      "ตกลง: จัดทำ Final SLD / Layout / Technical Scope ให้ลูกค้าลงนามยืนยัน",
      "ไม่ตกลง: รายงานผล Loss เข้า CRM พร้อมระบุเหตุผล Loss"
    ],
    "gridY": 1,
    "id": "node-2-8",
    "outputs": [
      "ตกลง -> Final SLD / Layout / Technical Scope ให้ลูกค้าลงนามยืนยัน",
      "ไม่ตกลง -> รายงานผล Loss เข้า CRM พร้อมระบุเหตุผล Loss"
    ],
    "upstreamIds": [
      "node-2-7a"
    ],
    "downstreamIds": [
      "node-2-10",
      "node-2-14"
    ],
    "width": 200,
    "title": "ลูกค้าตกลงติดตั้ง?",
    "description": "ตรวจสอบว่าลูกค้าตกลงติดตั้งหรือไม่",
    "gridX": 8,
    "code": "2.17",
    "swimlaneId": "sales"
  },
  {
    "title": "รายงานผล Loss เข้า CRM พร้อมระบุเหตุผล Loss",
    "width": 220,
    "gridX": 9,
    "type": "end",
    "description": "กรณีลูกค้าไม่ตกลงติดตั้ง ให้รายงานผล Loss เข้าสู่ระบบ CRM พร้อมระบุเหตุผล Loss",
    "businessRules": [
      "ต้องระบุเหตุผล Loss ลงใน CRM ทุกครั้ง"
    ],
    "id": "node-2-10",
    "upstreamIds": [
      "node-2-8",
      "node-1794540965655-pz46"
    ],
    "outputs": [
      "บันทึกสถานะ Loss และเหตุผลใน CRM"
    ],
    "tools": [
      "Pancake CRM"
    ],
    "x": 2540,
    "gridY": 2,
    "titleEn": "Report Loss in CRM with Loss Reason",
    "sectionId": "section-2",
    "inputs": [
      "เหตุผลที่ลูกค้าไม่ตกลงติดตั้ง"
    ],
    "height": 100,
    "swimlaneId": "sales",
    "code": "2.18",
    "downstreamIds": [],
    "y": 240
  },
  {
    "description": "จัดส่งเอกสาร Final SLD / Layout / Technical Scope ฉบับสมบูรณ์ให้ลูกค้าลงนามยืนยัน",
    "y": 65,
    "upstreamIds": [
      "node-2-8"
    ],
    "type": "process",
    "x": 2540,
    "gridY": 1,
    "businessRules": [
      "ลูกค้าต้องลงนามยืนยันใน Final SLD / Layout / Technical Scope ก่อนทำสัญญา"
    ],
    "tools": [
      "Final SLD & Layout Package",
      "Pancake CRM"
    ],
    "swimlaneId": "sales",
    "titleEn": "Final SLD / Layout / Technical Scope for Customer Sign-off",
    "inputs": [
      "คำตอบตกลงติดตั้งจากลูกค้า",
      "Final SLD / Layout / Technical Scope"
    ],
    "height": 127,
    "downstreamIds": [
      "node-2-15"
    ],
    "outputs": [
      "เอกสาร Final SLD / Layout / Technical Scope ที่ส่งให้ลูกค้าลงนาม"
    ],
    "code": "2.19",
    "id": "node-2-14",
    "sectionId": "section-2",
    "width": 220,
    "title": "Final SLD / Layout / Technical Scope ให้ลูกค้าลงนามยืนยัน",
    "gridX": 9
  },
  {
    "upstreamIds": [
      "node-2-14"
    ],
    "sectionId": "section-2",
    "downstreamIds": [
      "node-2-16",
      "node-1794541457248-bl71"
    ],
    "description": "ตรวจสอบว่าเอกสาร SLD และ Technical Scope ได้รับการลงนามครบถ้วนและยืนยันจากลูกค้าหรือไม่",
    "type": "decision",
    "titleEn": "Are SLD / Technical Scope Fully Signed and Confirmed?",
    "title": "SLD / Technical Scope ลงนามครบถ้วนและยืนยันหรือไม่?",
    "width": 220,
    "inputs": [
      "เอกสาร SLD / Technical Scope จากลูกค้า"
    ],
    "gridX": 10,
    "height": 109,
    "y": 60,
    "outputs": [
      "ยืนยัน -> จัดทำและลงนามสัญญา / Contract Signing",
      "ไม่ยืนยัน -> รับ Comment / Requirement เพิ่มเติมจากลูกค้าและสรุปส่งให้ทีม Technical"
    ],
    "code": "2.20",
    "swimlaneId": "sales",
    "x": 2860,
    "gridY": 1,
    "businessRules": [
      "ยืนยัน: เข้าสู่ขั้นตอนจัดทำและลงนามสัญญา (Contract Signing)",
      "ไม่ยืนยัน: รับ Comment / Requirement เพิ่มเติมและส่งให้ทีม Technical ประเมินผลกระทบ"
    ],
    "tools": [
      "Pancake CRM"
    ],
    "id": "node-2-15"
  },
  {
    "y": 350,
    "titleEn": "Receive Additional Customer Comments / Requirements and Summarize for Technical Team",
    "upstreamIds": [
      "node-2-15"
    ],
    "swimlaneId": "sales",
    "type": "process",
    "x": 2924,
    "downstreamIds": [
      "node-2-11"
    ],
    "width": 230,
    "title": "รับ Comment / Requirement เพิ่มเติมจากลูกค้าและสรุป Comment แล้วส่งให้ทีม Technical",
    "description": "รับ Comment หรือ Requirement เพิ่มเติมจากลูกค้า สรุปรายละเอียด Comment แล้วส่งต่อให้ทีม Technical ประเมินผลกระทบต่อ SLD / BOQ / Cost / Quotation",
    "gridX": 10,
    "businessRules": [
      "สรุป Comment ให้ชัดเจนแล้วส่งกลับไปประเมินผลกระทบต่อ SLD / BOQ / Cost / Quotation"
    ],
    "code": "2.21",
    "gridY": 3,
    "sectionId": "section-2",
    "outputs": [
      "สรุป Comment ส่งให้ทีม Technical"
    ],
    "tools": [
      "Pancake CRM",
      "Channel: SolEn_Project Proposal"
    ],
    "inputs": [
      "Comment / Requirement เพิ่มเติมจากลูกค้า"
    ],
    "height": 144,
    "id": "node-2-16"
  },
  {
    "y": 81,
    "titleEn": "Prepare and Sign Contract / Contract Signing",
    "downstreamIds": [
      "node-2-18"
    ],
    "title": "จัดทำและลงนามสัญญา / Contract Signing",
    "width": 220,
    "upstreamIds": [
      "node-2-19",
      "node-1794541457248-bl71"
    ],
    "code": "2.22",
    "gridX": 11,
    "swimlaneId": "sales",
    "x": 3624,
    "description": "ดำเนินการจัดทำสัญญาและส่งให้ผู้มีอำนาจลงนามสัญญา (Contract Signing)",
    "inputs": [
      "Final SLD / Technical Scope ที่ลงนามยืนยันแล้ว"
    ],
    "gridY": 1,
    "height": 127,
    "tools": [
      "Contract Template",
      "Pancake CRM"
    ],
    "id": "node-2-17",
    "businessRules": [
      "จัดทำสัญญาอ้างอิงตาม Final SLD / Technical Scope และใบเสนอราคาที่อนุมัติ"
    ],
    "type": "process",
    "sectionId": "section-2",
    "outputs": [
      "เอกสารสัญญา (Contract)"
    ]
  },
  {
    "title": "สัญญาลงนามครบถ้วนหรือไม่?",
    "width": 210,
    "type": "decision",
    "gridX": 12,
    "businessRules": [
      "ใช่: ส่งต่อไปยัง Section 3: Payment & Hold Slot Management",
      "ไม่: ติดตามเอกสาร / แก้ไขเงื่อนไข / ส่งกลับให้ผู้เกี่ยวข้องลงนามจนครบถ้วน"
    ],
    "titleEn": "Is the Contract Fully Signed?",
    "description": "ตรวจสอบว่าสัญญาได้รับการลงนามครบถ้วนทุกฝ่ายหรือไม่",
    "sectionId": "section-2",
    "id": "node-2-18",
    "upstreamIds": [
      "node-2-17",
      "node-1794541292986-zalw"
    ],
    "tools": [
      "Pancake CRM"
    ],
    "x": 3944,
    "gridY": 1,
    "inputs": [
      "เอกสารสัญญา"
    ],
    "swimlaneId": "sales",
    "height": 95,
    "downstreamIds": [
      "node-2-19",
      "node-2-9"
    ],
    "code": "2.23",
    "outputs": [
      "ใช่ -> ต่อ Section 3: Payment & Hold Slot Management",
      "ไม่ -> ติดตามเอกสาร / แก้ไขเงื่อนไข / ส่งกลับให้ผู้เกี่ยวข้องลงนาม"
    ],
    "y": 76
  },
  {
    "upstreamIds": [
      "node-2-18"
    ],
    "gridY": 2,
    "id": "node-2-19",
    "tools": [
      "Pancake CRM",
      "LINE OA",
      "Email"
    ],
    "titleEn": "Follow up Documents / Revise Terms / Return to Relevant Parties for Signing",
    "code": "2.24",
    "y": 261,
    "description": "ติดตามเอกสารสัญญา แก้ไขเงื่อนไข (ถ้ามี) และส่งกลับให้ผู้เกี่ยวข้องลงนามให้ครบถ้วน",
    "x": 3939,
    "businessRules": [
      "วนกลับไปยังขั้นตอนจัดทำและลงนามสัญญาจนกว่าจะลงนามครบถ้วน"
    ],
    "swimlaneId": "sales",
    "title": "ติดตามเอกสาร / แก้ไขเงื่อนไข / ส่งกลับให้ผู้เกี่ยวข้องลงนาม",
    "width": 220,
    "downstreamIds": [
      "node-2-17",
      "node-1794541292986-zalw"
    ],
    "gridX": 12,
    "type": "process",
    "inputs": [
      "สัญญาที่ยังลงนามไม่ครบหรือมีประเด็นแก้ไขเงื่อนไข"
    ],
    "height": 127,
    "outputs": [
      "เอกสารสัญญาที่แก้ไขและส่งกลับไปลงนาม"
    ],
    "sectionId": "section-2"
  },
  {
    "description": "เมื่อสัญญาลงนามครบถ้วน ส่งต่อไปยัง Section 3: Payment & Hold Slot Management",
    "height": 117,
    "inputs": [
      "สัญญาที่ลงนามครบถ้วน",
      "Final SLD / Layout / BOQ"
    ],
    "tools": [
      "Pancake CRM"
    ],
    "x": 4264,
    "gridY": 1,
    "type": "handoff",
    "y": 76,
    "upstreamIds": [
      "node-2-18"
    ],
    "id": "node-2-9",
    "outputs": [
      "ส่งต่องานไปยัง Section 3: Payment & Hold Slot Management"
    ],
    "downstreamIds": [],
    "swimlaneId": "sales",
    "gridX": 13,
    "width": 230,
    "title": "→ ต่อ Section 3: Payment & Hold Slot Management",
    "sectionId": "section-2",
    "titleEn": "Proceed to Section 3: Payment & Hold Slot Management",
    "businessRules": [
      "ส่งต่อข้อมูลโครงการที่ลงนามสัญญาครบถ้วนไปยัง Section 3"
    ],
    "code": "2.25",
    "crossSectionLink": {
      "direction": "forward",
      "label": "ไป Section 3: Payment & Hold Slot Management →",
      "targetNodeId": "node-3-1",
      "targetSection": "section-3",
      "description": "ส่งต่อไปยัง Section 3: Payment & Hold Slot Management"
    }
  },
  {
    "code": "2.11-A",
    "sectionId": "section-2",
    "needsVerification": false,
    "title": "โครงการนี้เป็น PPA หรือไม่?",
    "width": 200,
    "titleEn": "โครงการนี้เป็น PPA หรือไม่?",
    "y": 237,
    "swimlaneId": "sales",
    "downstreamIds": [
      "node-2-7",
      "node-1794539150534-bltu"
    ],
    "height": 120,
    "x": 1479,
    "upstreamIds": [
      "node-2-6"
    ],
    "id": "node-1794473694997-o2r1",
    "description": "กรุณาระบุรายละเอียดกิจกรรมและวัตถุประสงค์ของขั้นตอนนี้ทางแผงตั้งค่าด้านขวา",
    "type": "decision"
  },
  {
    "gridY": 4,
    "x": 1463,
    "downstreamIds": [
      "node-1794539242202-vla9"
    ],
    "titleEn": "Assess Impact on SLD / BOQ / Cost / Quotation",
    "y": 511,
    "type": "process",
    "swimlaneId": "sales",
    "code": "2.01-PPA",
    "height": 108,
    "outputs": [
      "ผลการประเมินผลกระทบต่อราคา Scope และ Commercial Term"
    ],
    "sectionId": "section-2",
    "inputs": [
      "รายละเอียดการเปลี่ยน Scope / Equipment / SLD หรือ Comment จากลูกค้า"
    ],
    "gridX": 7,
    "description": "Project Engineer ประเมินผลกระทบจากการเปลี่ยนแปลงหรือ Comment ของลูกค้าต่อ SLD / BOQ / Cost / Quotation",
    "title": "เตรียมข้อมูลหลังสำรวจ แบบ / BOQ และข้อเสนอ EPC สำหรับ PPA โดยใช้ข้อมูลบริษัทเดิมจาก Section 1",
    "width": 230,
    "id": "node-1794539150534-bltu",
    "businessRules": [
      "ประเมินผลกระทบครบทุกด้านทั้ง SLD, BOQ, Cost และ Quotation"
    ],
    "upstreamIds": [
      "node-1794473694997-o2r1"
    ],
    "needsVerification": false
  },
  {
    "gridY": 4,
    "x": 1803,
    "downstreamIds": [
      "node-1794539291964-p5ct"
    ],
    "titleEn": "Assess Impact on SLD / BOQ / Cost / Quotation",
    "y": 508,
    "type": "process",
    "swimlaneId": "sales",
    "code": "2.02-PPA",
    "height": 108,
    "outputs": [
      "ผลการประเมินผลกระทบต่อราคา Scope และ Commercial Term"
    ],
    "sectionId": "section-2",
    "inputs": [
      "รายละเอียดการเปลี่ยน Scope / Equipment / SLD หรือ Comment จากลูกค้า"
    ],
    "gridX": 7,
    "description": "Project Engineer ประเมินผลกระทบจากการเปลี่ยนแปลงหรือ Comment ของลูกค้าต่อ SLD / BOQ / Cost / Quotation",
    "title": "ส่งข้อมูลหลังสำรวจให้ ETHOZ พิจารณาและยืนยันข้อเสนอ PPA",
    "width": 230,
    "id": "node-1794539242202-vla9",
    "businessRules": [
      "ประเมินผลกระทบครบทุกด้านทั้ง SLD, BOQ, Cost และ Quotation"
    ],
    "upstreamIds": [
      "node-1794539150534-bltu"
    ],
    "needsVerification": false
  },
  {
    "code": "2.03-PPA",
    "sectionId": "section-2",
    "needsVerification": false,
    "title": "ผลพิจารณาข้อเสนอ PPA จาก ETHOZ เป็นอย่างไร?",
    "width": 200,
    "titleEn": "ผลพิจารณาข้อเสนอ PPA จาก ETHOZ เป็นอย่างไร?",
    "y": 504,
    "swimlaneId": "sales",
    "downstreamIds": [
      "node-2-7",
      "node-2-11",
      "node-1794540965655-pz46"
    ],
    "height": 120,
    "x": 2247,
    "upstreamIds": [
      "node-1794539242202-vla9"
    ],
    "id": "node-1794539291964-p5ct",
    "description": "กรุณาระบุรายละเอียดกิจกรรมและวัตถุประสงค์ของขั้นตอนนี้ทางแผงตั้งค่าด้านขวา",
    "type": "decision"
  },
  {
    "y": 542,
    "inputs": [
      "Feedback จากการ Review ของลูกค้า"
    ],
    "outputs": [
      "ไม่ -> ลูกค้าตกลงติดตั้ง?",
      "ใช่ -> ประเมินผลกระทบต่อ SLD / BOQ / Cost / Quotation"
    ],
    "height": 109,
    "title": "ลูกค้าต้องการเปลี่ยนเป็นซื้อเองหรือสินเชื่อหรือไม่?",
    "width": 220,
    "code": "2.04-PPA",
    "gridX": 7,
    "swimlaneId": "sales",
    "x": 2615,
    "businessRules": [
      "ไม่: เข้าสู่การยืนยันว่าลูกค้าตกลงติดตั้งหรือไม่",
      "ใช่: ส่งให้ Project Engineer ประเมินผลกระทบต่อ SLD / BOQ / Cost / Quotation"
    ],
    "upstreamIds": [
      "node-1794539291964-p5ct"
    ],
    "gridY": 3,
    "tools": [
      "Pancake CRM"
    ],
    "id": "node-1794540965655-pz46",
    "downstreamIds": [
      "node-2-6",
      "node-2-10"
    ],
    "type": "decision",
    "titleEn": "Is there any Change in Scope / Equipment / SLD after Quotation?",
    "description": "ตรวจสอบว่าลูกค้าต้องการเปลี่ยน Scope / Equipment / SLD หลังจากเสนอราคาหรือไม่",
    "sectionId": "section-2",
    "needsVerification": false
  },
  {
    "upstreamIds": [
      "node-1794541457248-bl71",
      "node-2-19"
    ],
    "gridY": 2,
    "id": "node-1794541292986-zalw",
    "titleEn": "Follow up Documents / Revise Terms / Return to Relevant Parties for Signing",
    "code": "2.05-PPA",
    "y": 327,
    "description": "ติดตามเอกสารสัญญา แก้ไขเงื่อนไข (ถ้ามี) และส่งกลับให้ผู้เกี่ยวข้องลงนามให้ครบถ้วน",
    "x": 3222,
    "businessRules": [
      "วนกลับไปยังขั้นตอนจัดทำและลงนามสัญญาจนกว่าจะลงนามครบถ้วน"
    ],
    "swimlaneId": "sales",
    "title": "ประสานจัดทำและลงนาม PPA: ETHOZ–ลูกค้า และ EPC: ETHOZ–SolEn",
    "width": 220,
    "downstreamIds": [
      "node-2-18"
    ],
    "gridX": 12,
    "type": "process",
    "inputs": [
      "สัญญาที่ยังลงนามไม่ครบหรือมีประเด็นแก้ไขเงื่อนไข"
    ],
    "height": 127,
    "outputs": [
      "เอกสารสัญญาที่แก้ไขและส่งกลับไปลงนาม"
    ],
    "sectionId": "section-2",
    "needsVerification": false
  },
  {
    "upstreamIds": [
      "node-2-15"
    ],
    "sectionId": "section-2",
    "downstreamIds": [
      "node-2-17",
      "node-1794541292986-zalw"
    ],
    "description": "ตรวจสอบว่าเอกสาร SLD และ Technical Scope ได้รับการลงนามครบถ้วนและยืนยันจากลูกค้าหรือไม่",
    "type": "decision",
    "titleEn": "Are SLD / Technical Scope Fully Signed and Confirmed?",
    "title": "ตรวจประเภทสัญญาตามรูปแบบการลงทุน",
    "width": 220,
    "inputs": [
      "เอกสาร SLD / Technical Scope จากลูกค้า"
    ],
    "gridX": 10,
    "height": 109,
    "y": 66,
    "outputs": [
      "ยืนยัน -> จัดทำและลงนามสัญญา / Contract Signing",
      "ไม่ยืนยัน -> รับ Comment / Requirement เพิ่มเติมจากลูกค้าและสรุปส่งให้ทีม Technical"
    ],
    "code": "2.20-A",
    "swimlaneId": "sales",
    "x": 3216,
    "gridY": 1,
    "businessRules": [
      "ยืนยัน: เข้าสู่ขั้นตอนจัดทำและลงนามสัญญา (Contract Signing)",
      "ไม่ยืนยัน: รับ Comment / Requirement เพิ่มเติมและส่งให้ทีม Technical ประเมินผลกระทบ"
    ],
    "tools": [
      "Pancake CRM"
    ],
    "id": "node-1794541457248-bl71",
    "needsVerification": false
  }
];

export const SECTION_2_EDGES: ProcessEdge[] = [
  {
    "target": "node-2-2a",
    "source": "node-2-1",
    "targetHandle": "left",
    "id": "edge-2-1_2-2a",
    "type": "default",
    "style": "solid",
    "sourceHandle": "top"
  },
  {
    "targetHandle": "left",
    "style": "solid",
    "type": "default",
    "sourceHandle": "right",
    "target": "node-2-2",
    "source": "node-2-1",
    "id": "edge-2-1_2-2"
  },
  {
    "sourceHandle": "right",
    "source": "node-2-2a",
    "target": "node-2-2b",
    "targetHandle": "left",
    "style": "solid",
    "type": "default",
    "id": "edge-2-2a_2-2b"
  },
  {
    "label": "ไม่",
    "type": "branch-no",
    "targetHandle": "left",
    "id": "edge-2-2b_2-2c",
    "target": "node-2-2c",
    "style": "solid",
    "sourceHandle": "right",
    "source": "node-2-2b"
  },
  {
    "targetHandle": "right-top",
    "id": "edge-2-2b_2-3",
    "source": "node-2-2b",
    "label": "ใช่",
    "target": "node-2-3",
    "style": "solid",
    "sourceHandle": "bottom",
    "type": "branch-yes"
  },
  {
    "id": "edge-2-2c_2-3",
    "targetHandle": "right-bottom",
    "source": "node-2-2c",
    "target": "node-2-3",
    "type": "default",
    "style": "solid",
    "sourceHandle": "bottom"
  },
  {
    "id": "edge-2-2_2-6",
    "source": "node-2-2",
    "sourceHandle": "right",
    "target": "node-2-6",
    "label": "ใช่",
    "targetHandle": "left",
    "style": "solid",
    "type": "branch-yes"
  },
  {
    "label": "ไม่ใช่",
    "id": "edge-2-2_2-3",
    "type": "branch-no",
    "targetHandle": "top",
    "sourceHandle": "bottom",
    "target": "node-2-3",
    "style": "solid",
    "source": "node-2-2"
  },
  {
    "targetHandle": "left",
    "style": "solid",
    "id": "edge-2-3_2-4",
    "source": "node-2-3",
    "target": "node-2-4",
    "type": "default",
    "sourceHandle": "bottom"
  },
  {
    "sourceHandle": "right",
    "source": "node-2-4",
    "target": "node-2-4a",
    "style": "solid",
    "targetHandle": "left",
    "type": "default",
    "id": "edge-2-4_2-4a"
  },
  {
    "label": "ไม่",
    "target": "node-2-4b",
    "targetHandle": "left",
    "source": "node-2-4a",
    "type": "branch-no",
    "sourceHandle": "right",
    "id": "edge-2-4a_2-4b",
    "style": "solid"
  },
  {
    "source": "node-2-4a",
    "sourceHandle": "bottom-left",
    "target": "node-2-5",
    "style": "solid",
    "id": "edge-2-4a_2-5",
    "type": "branch-yes",
    "targetHandle": "top-left",
    "label": "ใช่"
  },
  {
    "target": "node-2-5",
    "source": "node-2-4b",
    "type": "default",
    "id": "edge-2-4b_2-5",
    "targetHandle": "right-top",
    "style": "solid",
    "sourceHandle": "bottom"
  },
  {
    "target": "node-2-6",
    "type": "default",
    "source": "node-2-5",
    "sourceHandle": "top-right",
    "style": "solid",
    "targetHandle": "bottom-left",
    "id": "edge-2-5_2-6"
  },
  {
    "style": "solid",
    "sourceHandle": "right",
    "source": "node-2-6",
    "id": "edge-2-6_2-7",
    "targetHandle": "left",
    "target": "node-1794473694997-o2r1",
    "type": "default"
  },
  {
    "style": "solid",
    "targetHandle": "left",
    "sourceHandle": "bottom",
    "source": "node-2-7",
    "id": "edge-2-7_2-7a",
    "target": "node-2-7a",
    "type": "default"
  },
  {
    "type": "branch-yes",
    "style": "solid",
    "sourceHandle": "top",
    "label": "ไม่",
    "target": "node-2-8",
    "targetHandle": "left",
    "source": "node-2-7a",
    "id": "edge-2-7a_2-8"
  },
  {
    "id": "edge-2-7a_2-11",
    "label": "ใช่",
    "target": "node-2-11",
    "type": "branch-no",
    "source": "node-2-7a",
    "sourceHandle": "bottom",
    "targetHandle": "top",
    "style": "solid",
    "labelRatio": 0.7057
  },
  {
    "source": "node-2-11",
    "sourceHandle": "left",
    "style": "solid",
    "target": "node-2-12",
    "targetHandle": "top",
    "id": "edge-2-11_2-12",
    "type": "default"
  },
  {
    "target": "node-2-13",
    "targetHandle": "left",
    "type": "branch-yes",
    "source": "node-2-12",
    "style": "solid",
    "label": "ใช่",
    "sourceHandle": "right",
    "id": "edge-2-12_2-13"
  },
  {
    "target": "node-2-5",
    "source": "node-2-12",
    "type": "branch-no",
    "sourceHandle": "left",
    "style": "solid",
    "label": "ไม่",
    "targetHandle": "right-bottom",
    "id": "edge-2-12_2-5"
  },
  {
    "source": "node-2-13",
    "style": "solid",
    "targetHandle": "bottom",
    "target": "node-2-5",
    "id": "edge-2-13_2-5",
    "type": "loopback",
    "sourceHandle": "bottom"
  },
  {
    "sourceHandle": "bottom",
    "id": "edge-2-8_2-10",
    "source": "node-2-8",
    "label": "ไม่ตกลง",
    "target": "node-2-10",
    "type": "branch-no",
    "style": "solid",
    "targetHandle": "left"
  },
  {
    "id": "edge-2-8_2-14",
    "style": "solid",
    "targetHandle": "left",
    "source": "node-2-8",
    "target": "node-2-14",
    "sourceHandle": "right",
    "type": "branch-yes",
    "label": "ตกลง"
  },
  {
    "style": "solid",
    "targetHandle": "left",
    "id": "edge-2-14_2-15",
    "source": "node-2-14",
    "target": "node-2-15",
    "type": "default",
    "sourceHandle": "right"
  },
  {
    "source": "node-2-15",
    "target": "node-2-16",
    "label": "ไม่ยืนยัน",
    "sourceHandle": "bottom",
    "targetHandle": "top",
    "style": "solid",
    "id": "edge-2-15_2-16",
    "type": "branch-no",
    "waypoints": [
      {
        "x": 2970,
        "y": 169
      },
      {
        "x": 2970,
        "y": 291
      },
      {
        "x": 3039,
        "y": 291
      },
      {
        "x": 3039,
        "y": 420
      }
    ],
    "routeType": "custom"
  },
  {
    "targetHandle": "right",
    "type": "loopback",
    "style": "solid",
    "target": "node-2-11",
    "id": "edge-2-16_2-11",
    "source": "node-2-16",
    "sourceHandle": "bottom"
  },
  {
    "label": "ยืนยัน",
    "targetHandle": "left",
    "type": "branch-yes",
    "sourceHandle": "right",
    "id": "edge-2-15_2-17",
    "target": "node-1794541457248-bl71",
    "source": "node-2-15",
    "style": "solid"
  },
  {
    "targetHandle": "left",
    "id": "edge-2-17_2-18",
    "type": "default",
    "target": "node-2-18",
    "source": "node-2-17",
    "sourceHandle": "right",
    "style": "solid"
  },
  {
    "source": "node-2-18",
    "id": "edge-2-18_2-19",
    "style": "solid",
    "target": "node-2-19",
    "targetHandle": "top",
    "sourceHandle": "bottom",
    "type": "branch-no",
    "label": "ไม่"
  },
  {
    "sourceHandle": "left",
    "style": "solid",
    "id": "edge-2-19_2-17",
    "type": "loopback",
    "targetHandle": "bottom",
    "source": "node-2-19",
    "target": "node-2-17",
    "label": "กรณีซื้อเอง"
  },
  {
    "id": "edge-2-18_2-9",
    "type": "branch-yes",
    "target": "node-2-9",
    "source": "node-2-18",
    "style": "solid",
    "sourceHandle": "right",
    "label": "ใช่",
    "targetHandle": "left"
  },
  {
    "target": "node-2-7",
    "type": "branch-no",
    "color": "#e11d48",
    "targetHandle": "left",
    "id": "edge-1794474098411-43eq",
    "source": "node-1794473694997-o2r1",
    "label": "ไม่ใช่",
    "sourceHandle": "right"
  },
  {
    "type": "default",
    "id": "edge-1794474400112-g2e8",
    "targetHandle": "top-right",
    "sourceHandle": "right",
    "target": "node-2-6",
    "source": "node-2-2c"
  },
  {
    "id": "edge-1794539185382-ssrg",
    "source": "node-1794473694997-o2r1",
    "target": "node-1794539150534-bltu",
    "sourceHandle": "bottom",
    "targetHandle": "top",
    "type": "branch-yes",
    "label": "ใช่"
  },
  {
    "id": "edge-1794539273438-aaji",
    "source": "node-1794539150534-bltu",
    "target": "node-1794539242202-vla9",
    "sourceHandle": "right",
    "targetHandle": "left",
    "type": "default"
  },
  {
    "id": "edge-1794539301711-pl85",
    "source": "node-1794539242202-vla9",
    "target": "node-1794539291964-p5ct",
    "sourceHandle": "right",
    "targetHandle": "left",
    "type": "default"
  },
  {
    "id": "edge-1794539400139-07f6",
    "source": "node-1794539291964-p5ct",
    "target": "node-2-7",
    "sourceHandle": "top",
    "targetHandle": "right",
    "type": "branch-yes",
    "label": "ยืนยัน",
    "waypoints": [
      {
        "x": 2347,
        "y": 504
      },
      {
        "x": 2347,
        "y": 300
      },
      {
        "x": 2059,
        "y": 300
      }
    ],
    "routeType": "custom"
  },
  {
    "id": "edge-1794540782477-r5xx",
    "source": "node-1794539291964-p5ct",
    "target": "node-2-11",
    "sourceHandle": "bottom",
    "targetHandle": "top-right",
    "type": "branch-yes",
    "label": "แก้แบบ/ราคา/Scope"
  },
  {
    "id": "edge-1794540866797-96bo",
    "source": "node-1794539291964-p5ct",
    "target": "node-1794540965655-pz46",
    "sourceHandle": "right",
    "targetHandle": "left",
    "type": "branch-no",
    "label": "ไม่รับโครงการ",
    "waypoints": [
      {
        "x": 2447,
        "y": 576
      },
      {
        "x": 2509,
        "y": 576
      },
      {
        "x": 2509,
        "y": 572
      },
      {
        "x": 2570,
        "y": 572
      }
    ],
    "routeType": "custom",
    "color": "#e11d48",
    "labelRatio": 0.5192
  },
  {
    "id": "edge-1794541077703-f7w6",
    "source": "node-1794540965655-pz46",
    "target": "node-2-6",
    "sourceHandle": "bottom-left",
    "targetHandle": "bottom",
    "type": "branch-yes",
    "label": "เปลี่ยนรูปแบบ",
    "waypoints": [
      {
        "x": 2663,
        "y": 651
      },
      {
        "x": 2663,
        "y": 671
      },
      {
        "x": 1267,
        "y": 671
      },
      {
        "x": 1267,
        "y": 360
      }
    ],
    "routeType": "custom"
  },
  {
    "id": "edge-1794541098004-nacb",
    "source": "node-1794540965655-pz46",
    "target": "node-2-10",
    "sourceHandle": "top",
    "targetHandle": "bottom",
    "type": "branch-no",
    "label": "ไม่สนใจทุกทางเลือก",
    "color": "#e11d48"
  },
  {
    "id": "edge-1794541509053-agcd",
    "source": "node-1794541457248-bl71",
    "target": "node-2-17",
    "sourceHandle": "right",
    "targetHandle": "left",
    "type": "branch-yes",
    "label": "ซื้อเอง/สินเชื่อ",
    "labelRatio": 0.5566
  },
  {
    "id": "edge-1794541527400-egm9",
    "source": "node-1794541457248-bl71",
    "target": "node-1794541292986-zalw",
    "sourceHandle": "bottom",
    "targetHandle": "top",
    "type": "branch-yes",
    "label": "PPA",
    "labelRatio": 0.4921
  },
  {
    "id": "edge-1794541563160-katc",
    "source": "node-1794541292986-zalw",
    "target": "node-2-18",
    "sourceHandle": "right",
    "targetHandle": "left-bottom",
    "type": "default",
    "waypoints": [
      {
        "x": 3443,
        "y": 393
      },
      {
        "x": 3896,
        "y": 393
      },
      {
        "x": 3896,
        "y": 150
      },
      {
        "x": 3944,
        "y": 150
      }
    ],
    "routeType": "custom"
  },
  {
    "id": "edge-1794541743538-vpw2",
    "source": "node-2-19",
    "target": "node-1794541292986-zalw",
    "sourceHandle": "bottom",
    "targetHandle": "right-bottom",
    "type": "loopback",
    "label": "กรณี PPA",
    "color": "#d97706",
    "arrowType": "end",
    "style": "solid"
  }
];

export const SECTION_2_SCENARIOS: Scenario[] = [
  {
    id: 'scenario-section-2-ppa-happy',
    title: 'เส้นทาง Solar PPA (ETHOZ) -> ยืนยันข้อเสนอ -> ทำสัญญา PPA & EPC -> ส่งต่อ Section 3',
    titleEn: 'Solar PPA Section 2 Happy Path to Section 3',
    description: 'เลือก Solar PPA -> รวบรวมข้อมูลโครงการ -> ETHOZ ยืนยันข้อเสนอ PPA -> ส่ง Proposal ให้ลูกค้า -> ลูกค้าตกลง -> ทำสัญญา PPA (ETHOZ-ลูกค้า) และ EPC (ETHOZ-SolEn) -> ครบถ้วนส่งต่อ Section 3',
    outcome: 'success',
    steps: [
      { nodeId: 'node-2-1', note: 'รับข้อมูล Site Survey จาก Section 1' },
      { nodeId: 'node-2-2a', note: 'รับ TOR / Technical Spec' },
      { nodeId: 'node-2-2b', note: 'TOR/Spec ครบถ้วน', decisionChoice: 'ใช่' },
      { nodeId: 'node-2-3', note: 'แจ้ง Project Engineer จัดทำ BOQ & Layout' },
      { nodeId: 'node-2-4', note: 'Project Engineer จัดทำ BOQ & Layout' },
      { nodeId: 'node-2-4a', note: 'SLD/BOQ/Cost สอดคล้องกัน', decisionChoice: 'ใช่' },
      { nodeId: 'node-2-5', note: 'แจ้ง Sales Engineer ใน Channel' },
      { nodeId: 'node-2-6', note: 'จัดทำใบเสนอราคา/ข้อเสนอ EPC ให้ Manager อนุมัติ' },
      { nodeId: 'node-1794473694997-o2r1', note: 'เลือกรูปแบบ Solar PPA', decisionChoice: 'Solar PPA' },
      { nodeId: 'node-1794539150534-bltu', note: 'รวบรวมเอกสารและข้อเสนอ PPA' },
      { nodeId: 'node-1794539242202-vla9', note: 'ส่ง ETHOZ พิจารณาและยืนยันเงื่อนไข PPA' },
      { nodeId: 'node-1794539291964-p5ct', note: 'ETHOZ ยืนยันข้อเสนอ PPA', decisionChoice: 'ยืนยันข้อเสนอ' },
      { nodeId: 'node-2-7', note: 'ส่ง Proposal ที่ ETHOZ ยืนยันให้ลูกค้า Review' },
      { nodeId: 'node-2-7a', note: 'ไม่มีการเปลี่ยน Scope', decisionChoice: 'ไม่' },
      { nodeId: 'node-2-8', note: 'ลูกค้าตกลงติดตั้ง', decisionChoice: 'ตกลง' },
      { nodeId: 'node-2-14', note: 'Final SLD/Layout ให้ลูกค้าลงนาม' },
      { nodeId: 'node-2-15', note: 'SLD ลงนามครบถ้วน', decisionChoice: 'ยืนยัน' },
      { nodeId: 'node-1794541457248-bl71', note: 'รูปแบบ Solar PPA', decisionChoice: 'Solar PPA' },
      { nodeId: 'node-1794541292986-zalw', note: 'จัดทำและลงนามสัญญา 2 ชุด: PPA (ETHOZ-ลูกค้า) และ EPC (ETHOZ-SolEn)' },
      { nodeId: 'node-2-18', note: 'สัญญาลงนามครบถ้วนทั้ง 2 ชุด', decisionChoice: 'ครบถ้วน' },
      { nodeId: 'node-2-9', note: 'ส่งต่อ Section 3: Payment & Hold Slot Management' },
    ],
  },
  {
    id: 'scenario-section-2-direct-happy',
    title: 'เส้นทาง ซื้อเอง/สินเชื่อ -> อนุมัติ Proposal -> ลงนามสัญญา EPC -> ส่งต่อ Section 3',
    titleEn: 'Direct / Hire Purchase Happy Path to Section 3',
    description: 'เลือก ซื้อเอง/สินเชื่อ -> Manager อนุมัติ -> ส่ง Proposal -> ลูกค้าตกลง -> ลงนามสัญญา EPC -> ครบถ้วนส่งต่อ Section 3',
    outcome: 'success',
    steps: [
      { nodeId: 'node-2-1', note: 'รับข้อมูล Site Survey จาก Section 1' },
      { nodeId: 'node-2-2', note: 'ตรวจสอบ Standard Package', decisionChoice: 'ใช่' },
      { nodeId: 'node-2-6', note: 'จัดทำใบเสนอราคาให้ Manager อนุมัติ' },
      { nodeId: 'node-1794473694997-o2r1', note: 'เลือก ซื้อเอง/สินเชื่อ', decisionChoice: 'ซื้อเอง / สินเชื่อ' },
      { nodeId: 'node-2-7', note: 'ส่ง Proposal ให้ลูกค้า Review' },
      { nodeId: 'node-2-7a', note: 'ไม่มีการเปลี่ยน Scope', decisionChoice: 'ไม่' },
      { nodeId: 'node-2-8', note: 'ลูกค้าตกลงติดตั้ง', decisionChoice: 'ตกลง' },
      { nodeId: 'node-2-14', note: 'Final SLD ให้ลูกค้าลงนาม' },
      { nodeId: 'node-2-15', note: 'SLD ลงนามครบถ้วน', decisionChoice: 'ยืนยัน' },
      { nodeId: 'node-1794541457248-bl71', note: 'ซื้อเอง/สินเชื่อ', decisionChoice: 'ซื้อเอง / สินเชื่อ' },
      { nodeId: 'node-2-17', note: 'จัดทำและลงนามสัญญา EPC' },
      { nodeId: 'node-2-18', note: 'สัญญาลงนามครบถ้วน', decisionChoice: 'ครบถ้วน' },
      { nodeId: 'node-2-9', note: 'ส่งต่อ Section 3: Payment & Hold Slot Management' },
    ],
  },
];
