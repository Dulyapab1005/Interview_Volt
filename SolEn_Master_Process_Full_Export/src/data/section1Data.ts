import { ProcessNode, ProcessEdge, Swimlane, Scenario } from '../types';

export const SECTION_1_SWIMLANES: Swimlane[] = [
  {
    "id": "customer",
    "name": "Customer / Lead Source",
    "nameEn": "Customer / Lead Source",
    "description": "ช่องทางการติดต่อและส่งข้อมูลเริ่มต้นของลูกค้า (Form และ Chat)",
    "role": "ผู้สนใจติดตั้งระบบโซลาร์เซลล์ / ช่องทางรับ Lead",
    "color": "#2563eb",
    "accentColor": "#3b82f6",
    "bgColor": "#eff6ff",
    "borderColor": "#bfdbfe",
    "textColor": "#1d4ed8",
    "y": 0,
    "height": 320,
    "iconName": "UserCheck"
  },
  {
    "id": "cs",
    "name": "CS",
    "nameEn": "Customer Service (CS)",
    "description": "ฝ่ายบริการลูกค้า ตอบแชทผ่าน Pancake CRM ติดตามผล และยืนยัน Qualified Lead",
    "role": "CS Agent / ทีมบริการลูกค้า",
    "color": "#059669",
    "accentColor": "#10b981",
    "bgColor": "#ecfdf5",
    "borderColor": "#a7f3d0",
    "textColor": "#047857",
    "y": 320,
    "height": 360,
    "iconName": "Headphones"
  },
  {
    "id": "sales",
    "name": "Sales / Sales Engineer",
    "nameEn": "Sales / Sales Engineer",
    "description": "ทีมวิศวกรฝ่ายขาย ติดต่อลูกค้าภายใน SLA 20 นาที แจ้งราคาเบื้องต้น คัดกรอง Solar PPA และนัดสำรวจหน้างาน",
    "role": "Sales Engineer (SE) / Sales Representative",
    "color": "#d97706",
    "accentColor": "#f59e0b",
    "bgColor": "#fffbeb",
    "borderColor": "#fde68a",
    "textColor": "#b45309",
    "y": 680,
    "height": 660,
    "iconName": "Briefcase"
  }
];

export const SECTION_1_NODES: ProcessNode[] = [
  {
    "downstreamIds": [
      "node-1-2"
    ],
    "gridY": 1,
    "titleEn": "Lead Submit via Form",
    "id": "node-1-1",
    "tools": [
      "Website Form",
      "Landing Page"
    ],
    "type": "start",
    "outputs": [
      "ข้อมูล Lead จาก Form"
    ],
    "code": "1.01",
    "swimlaneId": "customer",
    "y": 65,
    "height": 80,
    "inputs": [
      "ข้อมูลติดต่อ (ชื่อ, เบอร์โทร, พิกัดหน้างาน)",
      "ข้อมูลการใช้ไฟเบื้องต้น"
    ],
    "description": "ลูกค้ากรอกข้อมูลความสนใจติดตั้งโซลาร์เซลล์ผ่านแบบฟอร์มออนไลน์",
    "gridX": 1,
    "sectionId": "section-1",
    "upstreamIds": [],
    "x": 60,
    "title": "Lead Submit ผ่าน Form",
    "width": 200,
    "businessRules": [
      "เมื่อลูกค้า Submit ข้อมูลจะส่งเข้าสู่ระบบ CRM ทันที"
    ]
  },
  {
    "width": 200,
    "title": "เข้าสู่ CRM ทันที",
    "description": "ข้อมูลจาก Form เข้าสู่ระบบ CRM ทันทีและส่งต่อไปยังขั้นตอน Auto-assign ให้ Sales Engineer รับ Lead",
    "gridX": 2,
    "type": "process",
    "downstreamIds": [
      "node-1-9"
    ],
    "upstreamIds": [
      "node-1-1"
    ],
    "outputs": [
      "Lead Record ใน CRM พร้อมส่ง Auto-assign"
    ],
    "businessRules": [
      "เชื่อมโยงตรงเข้าสู่กระบวนการ Auto-assign ตาม Rule-based ส่ง Sales Engineer รับ Lead"
    ],
    "gridY": 1,
    "code": "1.02",
    "swimlaneId": "customer",
    "tools": [
      "Pancake CRM",
      "Webhook / API"
    ],
    "x": 340,
    "titleEn": "Enter CRM Immediately",
    "id": "node-1-2",
    "inputs": [
      "ข้อมูล Lead จาก Form"
    ],
    "height": 80,
    "y": 65,
    "sectionId": "section-1"
  },
  {
    "titleEn": "Customer Inbound Chat",
    "height": 80,
    "type": "start",
    "inputs": [
      "ข้อความทักแชทจากลูกค้า"
    ],
    "gridX": 1,
    "width": 200,
    "title": "ลูกค้าทักแชทเข้ามา",
    "businessRules": [
      "ส่งต่อให้ทีม CS ตอบแชทผ่าน Pancake CRM"
    ],
    "upstreamIds": [],
    "y": 195,
    "downstreamIds": [
      "node-1-4"
    ],
    "id": "node-1-3",
    "description": "ลูกค้าทักแชทสอบถามเข้ามาผ่านช่องทางโซเชียลมีเดียหรือ LINE OA",
    "x": 60,
    "outputs": [
      "Chat Conversation ในระบบ Pancake CRM"
    ],
    "code": "1.03",
    "tools": [
      "LINE OA",
      "Facebook Messenger"
    ],
    "swimlaneId": "customer",
    "gridY": 2,
    "sectionId": "section-1"
  },
  {
    "gridY": 3,
    "id": "node-1-4",
    "tools": [
      "Pancake CRM",
      "LINE OA"
    ],
    "sectionId": "section-1",
    "type": "process",
    "titleEn": "CS Replies via Pancake CRM",
    "businessRules": [
      "บันทึกข้อมูลการสนทนาใน Pancake CRM"
    ],
    "upstreamIds": [
      "node-1-3"
    ],
    "code": "1.04",
    "x": 340,
    "downstreamIds": [
      "node-1-5"
    ],
    "gridX": 2,
    "outputs": [
      "ข้อมูลการสนทนาและแนวโน้มความสนใจของลูกค้า"
    ],
    "title": "CS ตอบแชท ผ่าน Pancake CRM",
    "width": 210,
    "y": 385,
    "height": 80,
    "description": "ทีม CS ตอบแชทลูกค้าผ่านระบบ Pancake CRM เพื่อคัดกรองความสนใจและสอบถามข้อมูลเบื้องต้น",
    "inputs": [
      "Chat Conversation จากลูกค้า"
    ],
    "swimlaneId": "cs"
  },
  {
    "id": "node-1-5",
    "x": 640,
    "titleEn": "Customer Replied / Interested?",
    "tools": [
      "Pancake CRM"
    ],
    "businessRules": [
      "สนใจ/ตอบกลับ: เข้าสู่การ Follow up หลัง 5 วัน เมื่อลูกค้ามีแนวโน้มสนใจ",
      "ไม่ตอบกลับ: ไม่ต้อง Follow up (จบ)"
    ],
    "code": "1.05",
    "gridY": 3,
    "y": 385,
    "type": "decision",
    "swimlaneId": "cs",
    "description": "ตรวจสอบว่าลูกค้าตอบกลับแชทและมีแนวโน้มสนใจหรือไม่",
    "downstreamIds": [
      "node-1-6",
      "node-1-7"
    ],
    "title": "ลูกค้าตอบกลับ / มีแนวโน้มสนใจ?",
    "width": 210,
    "gridX": 3,
    "upstreamIds": [
      "node-1-4"
    ],
    "inputs": [
      "สถานะการตอบกลับของลูกค้า"
    ],
    "outputs": [
      "สนใจ/ตอบกลับ -> Follow up หลัง 5 วัน",
      "ไม่ตอบกลับ -> ไม่ต้อง Follow up (จบ)"
    ],
    "height": 90,
    "sectionId": "section-1"
  },
  {
    "description": "CS ติดตามผล (Follow up) หลัง 5 วัน สำหรับลูกค้าที่มีแนวโน้มสนใจ เพื่อยืนยันเป็น Qualified Lead",
    "id": "node-1-6",
    "code": "1.06",
    "upstreamIds": [
      "node-1-5"
    ],
    "gridY": 3,
    "downstreamIds": [
      "node-1-8"
    ],
    "outputs": [
      "ผลการ Follow up พร้อมยืนยัน Qualified Lead"
    ],
    "tools": [
      "Pancake CRM",
      "LINE OA"
    ],
    "businessRules": [
      "ติดตามผลหลัง 5 วัน เมื่อลูกค้ามีแนวโน้มสนใจ"
    ],
    "titleEn": "Follow up after 5 Days when Customer is Interested",
    "x": 960,
    "sla": "5 วัน",
    "sectionId": "section-1",
    "type": "process",
    "swimlaneId": "cs",
    "width": 220,
    "title": "Follow up หลัง 5 วัน เมื่อลูกค้ามีแนวโน้มสนใจ",
    "y": 385,
    "inputs": [
      "ลูกค้าที่มีแนวโน้มสนใจ"
    ],
    "gridX": 4,
    "height": 85
  },
  {
    "y": 555,
    "tools": [
      "Pancake CRM"
    ],
    "sectionId": "section-1",
    "swimlaneId": "cs",
    "gridY": 4,
    "downstreamIds": [],
    "code": "1.07",
    "x": 960,
    "titleEn": "No Follow-up Needed (End)",
    "id": "node-1-7",
    "height": 75,
    "gridX": 4,
    "inputs": [
      "สถานะลูกค้าไม่ตอบกลับ"
    ],
    "width": 200,
    "title": "ไม่ต้อง Follow up (จบ)",
    "outputs": [
      "ปิดเคส (ไม่ต้อง Follow up)"
    ],
    "upstreamIds": [
      "node-1-5"
    ],
    "type": "end",
    "description": "กรณีลูกค้าไม่ตอบกลับ ไม่ต้องดำเนินการ Follow up ต่อ และจบกระบวนการ",
    "businessRules": [
      "จบกระบวนการสำหรับแชทที่ไม่ตอบกลับ"
    ]
  },
  {
    "titleEn": "Confirm Qualified Lead",
    "upstreamIds": [
      "node-1-6"
    ],
    "y": 385,
    "height": 80,
    "inputs": [
      "ข้อมูลลูกค้าที่ผ่านการคัดกรอง"
    ],
    "gridY": 3,
    "downstreamIds": [
      "node-1-9"
    ],
    "swimlaneId": "cs",
    "id": "node-1-8",
    "description": "CS ยืนยันสถานะเป็น Qualified Lead เพื่อส่งเข้าสู่ระบบ Auto-assign ให้ Sales Engineer",
    "x": 1280,
    "type": "process",
    "tools": [
      "Pancake CRM"
    ],
    "businessRules": [
      "ส่งต่อเข้าสู่ Auto-assign ตาม Rule-based ให้ Sales Engineer รับ Lead"
    ],
    "code": "1.08",
    "sectionId": "section-1",
    "outputs": [
      "Qualified Lead"
    ],
    "gridX": 5,
    "width": 200,
    "title": "ยืนยัน Qualified Lead"
  },
  {
    "code": "1.09",
    "height": 85,
    "inputs": [
      "Lead จาก Form (เข้าสู่ CRM ทันที)",
      "Qualified Lead จาก CS"
    ],
    "downstreamIds": [
      "node-1-10"
    ],
    "gridX": 6,
    "y": 760,
    "title": "Auto-assign ตาม Rule-based ส่ง Sales Engineer รับ Lead",
    "width": 220,
    "outputs": [
      "Assigned Lead สำหรับ Sales Engineer"
    ],
    "x": 1580,
    "swimlaneId": "sales",
    "upstreamIds": [
      "node-1-2",
      "node-1-8"
    ],
    "gridY": 5,
    "titleEn": "Rule-based Auto-assign to Sales Engineer",
    "id": "node-1-9",
    "tools": [
      "Pancake CRM"
    ],
    "description": "ระบบจ่ายงานอัตโนมัติ (Auto-assign) ตามเงื่อนไข Rule-based ส่งให้ Sales Engineer รับ Lead (รับจากทั้ง Form ที่เข้า CRM ทันที และจาก CS ที่ยืนยัน Qualified Lead)",
    "type": "process",
    "sectionId": "section-1",
    "businessRules": [
      "จ่ายงานอัตโนมัติตาม Rule-based ให้ Sales Engineer"
    ]
  },
  {
    "x": 1900,
    "id": "node-1-10",
    "gridY": 5,
    "tools": [
      "LINE OA",
      "Pancake CRM",
      "Phone"
    ],
    "swimlaneId": "sales",
    "downstreamIds": [
      "node-1-11"
    ],
    "titleEn": "Sales Engineer Contacts Customer within 20m SLA (Business Hours, LINE OA Primary)",
    "sla": "SLA 20 นาที",
    "type": "process",
    "y": 755,
    "sectionId": "section-1",
    "title": "Sales Engineer ติดต่อลูกค้าภายใน SLA 20 นาที (ไม่นับนอกเวลาทำการ, ใช้ LINE OA เป็นหลัก)",
    "width": 240,
    "gridX": 7,
    "description": "Sales Engineer ติดต่อลูกค้าภายใน SLA 20 นาที (ไม่นับนอกเวลาทำการ โดยใช้ LINE OA เป็นหลัก)",
    "code": "1.10",
    "inputs": [
      "Assigned Lead"
    ],
    "height": 95,
    "businessRules": [
      "SLA 20 นาที (ไม่นับนอกเวลาทำการ)",
      "ใช้ LINE OA เป็นช่องทางหลักในการติดต่อ"
    ],
    "outputs": [
      "ผลการติดต่อลูกค้า"
    ],
    "upstreamIds": [
      "node-1-9"
    ]
  },
  {
    "tools": [
      "Pancake CRM"
    ],
    "description": "ตรวจสอบว่าสามารถติดต่อลูกค้าได้หรือไม่",
    "gridY": 5,
    "outputs": [
      "ติดต่อได้ -> อัปเดต Status ใน CRM",
      "ติดต่อไม่ได้ -> SLA ติดต่อใหม่ภายใน X วัน"
    ],
    "code": "1.11",
    "upstreamIds": [
      "node-1-10",
      "node-1-15"
    ],
    "id": "node-1-11",
    "downstreamIds": [
      "node-1-12",
      "node-1-13"
    ],
    "title": "ติดต่อลูกค้าได้หรือไม่?",
    "width": 200,
    "inputs": [
      "ผลการติดต่อจาก Sales Engineer"
    ],
    "height": 88,
    "gridX": 8,
    "titleEn": "Can Contact Customer?",
    "type": "decision",
    "y": 760,
    "businessRules": [
      "ติดต่อได้: ไปยัง อัปเดต Status ใน CRM",
      "ติดต่อไม่ได้: ไปยัง SLA ติดต่อใหม่ภายใน X วัน (Retry ตามรอบที่กำหนด)"
    ],
    "swimlaneId": "sales",
    "x": 2240,
    "sectionId": "section-1"
  },
  {
    "code": "1.12",
    "inputs": [
      "ข้อมูลการติดต่อลูกค้า"
    ],
    "height": 80,
    "titleEn": "Update Status in CRM",
    "gridY": 5,
    "downstreamIds": [
      "node-1-14"
    ],
    "tools": [
      "Pancake CRM"
    ],
    "swimlaneId": "sales",
    "description": "เมื่อติดต่อลูกค้าได้ ทำการอัปเดต Status ล่าสุดลงในระบบ CRM",
    "outputs": [
      "Updated Status ใน CRM"
    ],
    "businessRules": [
      "อัปเดตสถานะใน CRM ทุกครั้งหลังติดต่อได้"
    ],
    "x": 2560,
    "sectionId": "section-1",
    "upstreamIds": [
      "node-1-11"
    ],
    "id": "node-1-12",
    "type": "process",
    "width": 190,
    "title": "อัปเดต Status ใน CRM",
    "y": 760,
    "gridX": 9
  },
  {
    "upstreamIds": [
      "node-1-11"
    ],
    "businessRules": [
      "ติดต่อใหม่ภายใน X วัน ตามรอบที่กำหนด"
    ],
    "y": 1140,
    "type": "process",
    "sla": "ภายใน X วัน",
    "titleEn": "SLA Retry Contact within X Days",
    "description": "กรณีติดต่อไม่ได้ ให้ดำเนินการติดต่อใหม่ภายใน X วัน (Retry ตามรอบที่กำหนด)",
    "tools": [
      "Pancake CRM",
      "LINE OA"
    ],
    "gridY": 7,
    "x": 2240,
    "outputs": [
      "การติดต่อซ้ำตามรอบ Retry"
    ],
    "swimlaneId": "sales",
    "height": 85,
    "inputs": [
      "รายการที่ติดต่อไม่ได้"
    ],
    "code": "1.13",
    "gridX": 8,
    "width": 220,
    "title": "SLA ติดต่อใหม่ภายใน X วัน (Retry ตามรอบที่กำหนด)",
    "id": "node-1-13",
    "sectionId": "section-1",
    "downstreamIds": [
      "node-1-15"
    ]
  },
  {
    "tools": [
      "Pancake CRM"
    ],
    "swimlaneId": "sales",
    "gridY": 7,
    "inputs": [
      "จำนวนครั้งที่ติดต่อซ้ำ"
    ],
    "height": 88,
    "downstreamIds": [
      "node-1-11",
      "node-1-16"
    ],
    "code": "1.14",
    "titleEn": "Retried More Than X Times?",
    "businessRules": [
      "ยังไม่เกิน - ลองใหม่: วนกลับไปติดต่อใหม่",
      "เกิน X ครั้ง: อัปเดต Status: ติดต่อไม่ได้เกิน X ครั้ง (จบ)"
    ],
    "type": "decision",
    "description": "ตรวจสอบว่าได้พยายามติดต่อซ้ำเกิน X ครั้งแล้วหรือไม่",
    "title": "ติดต่อซ้ำเกิน X ครั้งหรือไม่?",
    "width": 200,
    "gridX": 9,
    "y": 1140,
    "id": "node-1-15",
    "outputs": [
      "ยังไม่เกิน - ลองใหม่ -> วนกลับไปตรวจสอบ ติดต่อลูกค้าได้หรือไม่?",
      "เกิน X ครั้ง -> อัปเดต Status: ติดต่อไม่ได้เกิน X ครั้ง (จบ)"
    ],
    "sectionId": "section-1",
    "upstreamIds": [
      "node-1-13"
    ],
    "x": 2560
  },
  {
    "inputs": [
      "ผลการติดต่อซ้ำเกิน X ครั้ง"
    ],
    "type": "end",
    "id": "node-1-16",
    "title": "อัปเดต Status: ติดต่อไม่ได้เกิน X ครั้ง (จบ)",
    "width": 220,
    "height": 80,
    "gridX": 10,
    "outputs": [
      "Status: ติดต่อไม่ได้เกิน X ครั้ง (จบ)"
    ],
    "x": 3041,
    "sectionId": "section-1",
    "upstreamIds": [
      "node-1-15"
    ],
    "businessRules": [
      "บันทึกสถานะติดต่อไม่ได้เกิน X ครั้ง และปิดเคส"
    ],
    "description": "อัปเดตสถานะในระบบว่าติดต่อไม่ได้เกิน X ครั้ง และจบกระบวนการ",
    "y": 1134,
    "tools": [
      "Pancake CRM"
    ],
    "gridY": 7,
    "swimlaneId": "sales",
    "titleEn": "Update Status: Unreachable Exceeded X Times (End)",
    "needsVerification": false,
    "downstreamIds": [],
    "code": "1.15"
  },
  {
    "swimlaneId": "sales",
    "x": 3041,
    "outputs": [
      "รายละเอียดราคาและทางเลือกการลงทุนจาก Sales deck"
    ],
    "code": "1.16",
    "y": 754,
    "needsVerification": false,
    "title": "แจ้งรายละเอียดผ่าน Sales deck",
    "width": 210,
    "gridX": 10,
    "inputs": [
      "ข้อมูลความต้องการของลูกค้า",
      "ข้อเสนอทางเลือกอื่น (กรณี PPA ไม่เข้าเกณฑ์/ไม่ผ่าน)"
    ],
    "businessRules": [
      "อ้างอิงราคาและแพ็กเกจเบื้องต้นจาก Sales deck มาตรฐาน"
    ],
    "height": 80,
    "description": "Sales Engineer แจ้งรายละเอียดและราคาเบื้องต้นผ่าน Sales deck ให้ลูกค้าพิจารณา",
    "downstreamIds": [
      "node-1794537853360-lz5b"
    ],
    "sectionId": "section-1",
    "upstreamIds": [
      "node-1-12"
    ],
    "type": "process",
    "gridY": 5,
    "id": "node-1-14",
    "titleEn": "Provide Details via Sales Deck",
    "tools": [
      "Sales Deck",
      "LINE OA"
    ]
  },
  {
    "inputs": [
      "เหตุผลที่ลูกค้าไม่สนใจจาก 1.16-A หรือ 1.17"
    ],
    "height": 80,
    "tools": [
      "Pancake CRM"
    ],
    "type": "end",
    "x": 4031,
    "gridY": 7,
    "businessRules": [
      "ต้องระบุเหตุผล Loss ลงในระบบ CRM ทุกครั้ง"
    ],
    "id": "node-1-17",
    "swimlaneId": "sales",
    "titleEn": "Report Loss in CRM with Loss Reason",
    "y": 1239,
    "title": "รายงานผล Loss เข้า CRM พร้อมระบุเหตุผล Loss",
    "width": 230,
    "upstreamIds": [
      "node-1794537853360-lz5b",
      "node-1794538239922-yys8",
      "node-1794538851282-ulcu",
      "node-1794538443271-3ut7"
    ],
    "gridX": 14,
    "outputs": [
      "บันทึกผล Loss ใน CRM (จบ)"
    ],
    "sectionId": "section-1",
    "description": "กรณีลูกค้าไม่สนใจทุกทางเลือก หรือไม่สนใจสำรวจหน้างาน ให้รายงานผล Loss เข้า CRM พร้อมระบุเหตุผล Loss",
    "code": "1.18",
    "downstreamIds": []
  },
  {
    "code": "1.19",
    "businessRules": [
      "ใช่: ลง Calendar วันนัดสำรวจ ใน Pancake CRM",
      "ไม่ใช่: แจ้งลูกค้าว่าอยู่นอก Scope งานของ SolEn (จบ)"
    ],
    "description": "ตรวจสอบว่าหน้างานและความต้องการของลูกค้าอยู่ใน Criteria ที่ควรไปสำรวจหน้างานหรือไม่",
    "swimlaneId": "sales",
    "gridX": 15,
    "y": 750,
    "title": "อยู่ใน Criteria ที่ควรไปสำรวจหน้างาน?",
    "width": 210,
    "sectionId": "section-1",
    "upstreamIds": [
      "node-1794538851282-ulcu"
    ],
    "height": 88,
    "inputs": [
      "ข้อมูลสถานที่และเงื่อนไขลูกค้า"
    ],
    "id": "node-1-19",
    "outputs": [
      "ใช่ -> 1.21 ลง Calendar วันนัดสำรวจ ใน Pancake CRM",
      "ไม่ใช่ -> 1.20 แจ้งลูกค้าว่าอยู่นอก Scope งานของ SolEn (จบ)"
    ],
    "x": 4331,
    "gridY": 5,
    "titleEn": "Meets Criteria for Site Survey?",
    "tools": [
      "Pancake CRM"
    ],
    "downstreamIds": [
      "node-1-20",
      "node-1-21"
    ],
    "type": "decision"
  },
  {
    "downstreamIds": [],
    "inputs": [
      "ผลการประเมิน Criteria ไม่ผ่าน"
    ],
    "gridY": 7,
    "height": 80,
    "tools": [
      "LINE OA",
      "Pancake CRM"
    ],
    "titleEn": "Inform Customer Out of SolEn Scope (End)",
    "type": "end",
    "sectionId": "section-1",
    "outputs": [
      "แจ้งลูกค้าและปิดเคส (นอก Scope งานของ SolEn)"
    ],
    "title": "แจ้งลูกค้าว่าอยู่นอก Scope งานของ SolEn (จบ)",
    "width": 230,
    "upstreamIds": [
      "node-1-19"
    ],
    "code": "1.20",
    "gridX": 15,
    "x": 4551,
    "id": "node-1-21",
    "businessRules": [
      "ชี้แจงลูกค้าอย่างสุภาพว่าอยู่นอก Scope งานของ SolEn"
    ],
    "swimlaneId": "sales",
    "y": 1239,
    "description": "กรณีไม่อยู่ใน Criteria ที่กำหนด แจ้งลูกค้าว่าอยู่นอก Scope งานของ SolEn และจบกระบวนการ"
  },
  {
    "y": 750,
    "upstreamIds": [
      "node-1-19"
    ],
    "x": 4651,
    "businessRules": [
      "บันทึกวันนัดสำรวจลงใน Calendar ของ Pancake CRM"
    ],
    "description": "ลงตาราง Calendar วันนัดสำรวจหน้างานในระบบ Pancake CRM",
    "type": "process",
    "width": 210,
    "title": "ลง Calendar วันนัดสำรวจ ใน Pancake CRM",
    "titleEn": "Schedule Survey Date on Calendar in Pancake CRM",
    "id": "node-1-20",
    "gridX": 16,
    "inputs": [
      "วันและเวลานัดสำรวจที่ตกลงกับลูกค้า"
    ],
    "height": 80,
    "swimlaneId": "sales",
    "downstreamIds": [
      "node-1-22"
    ],
    "outputs": [
      "ตารางนัดสำรวจใน Pancake CRM Calendar"
    ],
    "code": "1.21",
    "sectionId": "section-1",
    "gridY": 5,
    "tools": [
      "Pancake CRM"
    ]
  },
  {
    "type": "process",
    "inputs": [
      "ตารางนัดสำรวจหน้างาน"
    ],
    "businessRules": [
      "เก็บข้อมูลโครงสร้างหลังคา จุดติดตั้ง และระบบไฟฟ้าหน้างานให้ครบถ้วน"
    ],
    "height": 80,
    "description": "ดำเนินการเข้าสำรวจหน้างานตามวันนัดหมาย",
    "title": "สำรวจหน้างาน",
    "width": 190,
    "titleEn": "Site Survey",
    "gridX": 17,
    "upstreamIds": [
      "node-1-20"
    ],
    "y": 750,
    "outputs": [
      "ข้อมูลและรูปถ่ายจากการสำรวจหน้างาน"
    ],
    "swimlaneId": "sales",
    "sectionId": "section-1",
    "id": "node-1-22",
    "tools": [
      "Site Survey Checklist"
    ],
    "x": 4951,
    "code": "1.22",
    "gridY": 5,
    "downstreamIds": [
      "node-1-23"
    ]
  },
  {
    "upstreamIds": [
      "node-1-22"
    ],
    "businessRules": [
      "SLA ส่งข้อมูล Site Survey เข้าระบบภายใน 1 วันทำการ"
    ],
    "y": 745,
    "outputs": [
      "ข้อมูล Site Survey ในระบบ (ส่งต่อ Section 2)"
    ],
    "sectionId": "section-1",
    "x": 5231,
    "description": "ส่งข้อมูล Site Survey เข้าระบบภายใน 1 วันทำการ เพื่อส่งต่องานไปยัง Section 2 (Site Survey → Quotation → Deal Confirmation)",
    "gridY": 5,
    "type": "handoff",
    "sla": "ภายใน 1 วันทำการ",
    "tools": [
      "Pancake CRM"
    ],
    "code": "1.23",
    "id": "node-1-23",
    "crossSectionLink": {
      "label": "ไป Section 2: Site Survey & Quotation →",
      "direction": "forward",
      "targetSection": "section-2",
      "targetNodeId": "node-2-1",
      "description": "ส่งต่อข้อมูล Site Survey ไปยัง Section 2"
    },
    "downstreamIds": [],
    "swimlaneId": "sales",
    "titleEn": "Submit Site Survey Data into System within 1 Business Day (To Section 2)",
    "gridX": 18,
    "height": 95,
    "inputs": [
      "ข้อมูลจากการสำรวจหน้างาน"
    ],
    "title": "ส่งข้อมูล Site Survey เข้าระบบภายใน 1 วันทำการ (ต่อ Section 2)",
    "width": 240
  },
  {
    "id": "node-1794537853360-lz5b",
    "sectionId": "section-1",
    "code": "1.16-A",
    "title": "ลูกค้าสนใจลงทุนแบบใด",
    "titleEn": "New Step S1.24",
    "type": "decision",
    "swimlaneId": "sales",
    "x": 3384,
    "y": 742,
    "width": 200,
    "height": 120,
    "description": "กรุณาระบุรายละเอียดกิจกรรมและวัตถุประสงค์ของขั้นตอนนี้ทางแผงตั้งค่าด้านขวา",
    "upstreamIds": [
      "node-1-14"
    ],
    "downstreamIds": [
      "node-1794538086068-8as8",
      "node-1-17",
      "node-1794538851282-ulcu"
    ],
    "needsVerification": false
  },
  {
    "swimlaneId": "sales",
    "x": 3379,
    "outputs": [
      "รายละเอียดราคาและทางเลือกการลงทุนจาก Sales deck"
    ],
    "code": "1.01-PPA",
    "y": 1034,
    "needsVerification": false,
    "title": "รวบรวมข้อมูลและคัดกรอง PPA เบื้องต้น",
    "width": 210,
    "gridX": 10,
    "inputs": [
      "ข้อมูลความต้องการของลูกค้า",
      "ข้อเสนอทางเลือกอื่น (กรณี PPA ไม่เข้าเกณฑ์/ไม่ผ่าน)"
    ],
    "businessRules": [
      "อ้างอิงราคาและแพ็กเกจเบื้องต้นจาก Sales deck มาตรฐาน"
    ],
    "height": 80,
    "description": "Sales Engineer แจ้งรายละเอียดและราคาเบื้องต้นผ่าน Sales deck ให้ลูกค้าพิจารณา",
    "downstreamIds": [
      "node-1794538239922-yys8"
    ],
    "sectionId": "section-1",
    "upstreamIds": [
      "node-1794537853360-lz5b",
      "node-1794538239922-yys8",
      "node-1794538443271-3ut7"
    ],
    "type": "process",
    "gridY": 5,
    "id": "node-1794538086068-8as8",
    "titleEn": "Provide Details via Sales Deck"
  },
  {
    "id": "node-1794538239922-yys8",
    "sectionId": "section-1",
    "code": "1.02-PPA",
    "title": "ข้อมูลครบและเข้าเกณฑ์ส่งพิจารณา PPA เบื้องต้นหรือไม่?",
    "titleEn": "New Step S1.24",
    "type": "decision",
    "swimlaneId": "sales",
    "x": 3733,
    "y": 1027,
    "width": 200,
    "height": 120,
    "description": "กรุณาระบุรายละเอียดกิจกรรมและวัตถุประสงค์ของขั้นตอนนี้ทางแผงตั้งค่าด้านขวา",
    "upstreamIds": [
      "node-1794538086068-8as8"
    ],
    "downstreamIds": [
      "node-1-17",
      "node-1794538086068-8as8",
      "node-1794538381978-o8xa"
    ],
    "needsVerification": false
  },
  {
    "swimlaneId": "sales",
    "x": 4158,
    "outputs": [
      "รายละเอียดราคาและทางเลือกการลงทุนจาก Sales deck"
    ],
    "code": "1.03-PPA",
    "y": 1036,
    "needsVerification": false,
    "title": "ส่งข้อมูลให้ ETHOZ พิจารณาเบื้องต้นและติดตามผล",
    "width": 210,
    "gridX": 10,
    "inputs": [
      "ข้อมูลความต้องการของลูกค้า",
      "ข้อเสนอทางเลือกอื่น (กรณี PPA ไม่เข้าเกณฑ์/ไม่ผ่าน)"
    ],
    "businessRules": [
      "อ้างอิงราคาและแพ็กเกจเบื้องต้นจาก Sales deck มาตรฐาน"
    ],
    "height": 80,
    "description": "Sales Engineer แจ้งรายละเอียดและราคาเบื้องต้นผ่าน Sales deck ให้ลูกค้าพิจารณา",
    "downstreamIds": [
      "node-1794538443271-3ut7"
    ],
    "sectionId": "section-1",
    "upstreamIds": [
      "node-1794538239922-yys8"
    ],
    "type": "process",
    "gridY": 5,
    "id": "node-1794538381978-o8xa",
    "titleEn": "Provide Details via Sales Deck"
  },
  {
    "id": "node-1794538443271-3ut7",
    "sectionId": "section-1",
    "code": "1.04-PPA",
    "title": "ผลพิจารณาเบื้องต้นจาก ETHOZ เป็นอย่างไร?",
    "titleEn": "New Step S1.24",
    "type": "decision",
    "swimlaneId": "sales",
    "x": 4467,
    "y": 1028,
    "width": 200,
    "height": 120,
    "description": "กรุณาระบุรายละเอียดกิจกรรมและวัตถุประสงค์ของขั้นตอนนี้ทางแผงตั้งค่าด้านขวา",
    "upstreamIds": [
      "node-1794538381978-o8xa"
    ],
    "downstreamIds": [
      "node-1794538086068-8as8",
      "node-1794538851282-ulcu",
      "node-1-17"
    ],
    "needsVerification": false
  },
  {
    "id": "node-1794538851282-ulcu",
    "sectionId": "section-1",
    "code": "1.17",
    "title": "ลูกค้าสนใจสำรวจหน้างาน?",
    "titleEn": "New Step S1.24",
    "type": "decision",
    "swimlaneId": "sales",
    "x": 3870,
    "y": 745,
    "width": 200,
    "height": 120,
    "description": "กรุณาระบุรายละเอียดกิจกรรมและวัตถุประสงค์ของขั้นตอนนี้ทางแผงตั้งค่าด้านขวา",
    "upstreamIds": [
      "node-1794537853360-lz5b",
      "node-1794538443271-3ut7"
    ],
    "downstreamIds": [
      "node-1-19",
      "node-1-17"
    ],
    "needsVerification": false
  }
];

export const SECTION_1_EDGES: ProcessEdge[] = [
  {
    "targetHandle": "left",
    "source": "node-1-1",
    "target": "node-1-2",
    "style": "solid",
    "sourceHandle": "right",
    "id": "edge-1-1_1-2",
    "type": "default"
  },
  {
    "sourceHandle": "right",
    "target": "node-1-9",
    "type": "default",
    "source": "node-1-2",
    "style": "solid",
    "id": "edge-1-2_1-9",
    "targetHandle": "top-left"
  },
  {
    "source": "node-1-3",
    "sourceHandle": "right",
    "target": "node-1-4",
    "id": "edge-1-3_1-4",
    "targetHandle": "top",
    "style": "solid",
    "type": "default"
  },
  {
    "sourceHandle": "right",
    "type": "default",
    "target": "node-1-5",
    "source": "node-1-4",
    "id": "edge-1-4_1-5",
    "style": "solid",
    "targetHandle": "left"
  },
  {
    "sourceHandle": "right",
    "style": "solid",
    "type": "branch-yes",
    "target": "node-1-6",
    "label": "สนใจ/ตอบกลับ",
    "source": "node-1-5",
    "targetHandle": "left",
    "id": "edge-1-5_1-6"
  },
  {
    "source": "node-1-5",
    "sourceHandle": "bottom",
    "label": "ไม่ตอบกลับ",
    "target": "node-1-7",
    "style": "solid",
    "targetHandle": "left",
    "type": "branch-no",
    "id": "edge-1-5_1-7"
  },
  {
    "targetHandle": "left",
    "source": "node-1-6",
    "target": "node-1-8",
    "style": "solid",
    "type": "default",
    "sourceHandle": "right",
    "id": "edge-1-6_1-8"
  },
  {
    "targetHandle": "top-right",
    "style": "solid",
    "type": "default",
    "target": "node-1-9",
    "source": "node-1-8",
    "sourceHandle": "right",
    "id": "edge-1-8_1-9"
  },
  {
    "sourceHandle": "right",
    "style": "solid",
    "id": "edge-1-9_1-10",
    "source": "node-1-9",
    "target": "node-1-10",
    "type": "default",
    "targetHandle": "left"
  },
  {
    "type": "default",
    "target": "node-1-11",
    "sourceHandle": "right",
    "source": "node-1-10",
    "targetHandle": "left",
    "style": "solid",
    "id": "edge-1-10_1-11"
  },
  {
    "label": "ติดต่อได้",
    "type": "branch-yes",
    "targetHandle": "left",
    "sourceHandle": "right",
    "target": "node-1-12",
    "source": "node-1-11",
    "style": "solid",
    "id": "edge-1-11_1-12"
  },
  {
    "label": "ติดต่อไม่ได้",
    "type": "branch-no",
    "target": "node-1-13",
    "targetHandle": "left",
    "source": "node-1-11",
    "sourceHandle": "bottom-left",
    "id": "edge-1-11_1-13",
    "style": "solid"
  },
  {
    "sourceHandle": "right",
    "id": "edge-1-13_1-15",
    "type": "default",
    "style": "solid",
    "target": "node-1-15",
    "source": "node-1-13",
    "targetHandle": "left"
  },
  {
    "id": "edge-1-15_1-11",
    "source": "node-1-15",
    "sourceHandle": "top",
    "label": "ยังไม่เกิน - ลองใหม่",
    "target": "node-1-11",
    "targetHandle": "bottom-right",
    "style": "solid",
    "type": "loopback"
  },
  {
    "type": "branch-no",
    "id": "edge-1-15_1-16",
    "style": "solid",
    "targetHandle": "left",
    "sourceHandle": "right",
    "target": "node-1-16",
    "label": "เกิน X ครั้ง",
    "source": "node-1-15"
  },
  {
    "sourceHandle": "right",
    "source": "node-1-12",
    "target": "node-1-14",
    "style": "solid",
    "type": "default",
    "targetHandle": "left",
    "id": "edge-1-12_1-14"
  },
  {
    "id": "edge-1-19_1-20",
    "targetHandle": "left",
    "label": "ใช่",
    "sourceHandle": "right",
    "style": "solid",
    "source": "node-1-19",
    "type": "branch-yes",
    "target": "node-1-20"
  },
  {
    "style": "solid",
    "targetHandle": "right",
    "id": "edge-1-19_1-21",
    "type": "branch-no",
    "source": "node-1-19",
    "target": "node-1-21",
    "label": "ไม่ใช่",
    "sourceHandle": "bottom"
  },
  {
    "targetHandle": "left",
    "sourceHandle": "right",
    "style": "solid",
    "source": "node-1-20",
    "target": "node-1-22",
    "type": "default",
    "id": "edge-1-20_1-22"
  },
  {
    "type": "handoff",
    "target": "node-1-23",
    "targetHandle": "left",
    "source": "node-1-22",
    "id": "edge-1-22_1-23",
    "sourceHandle": "right",
    "style": "solid"
  },
  {
    "id": "edge-1794538052155-tlx6",
    "source": "node-1-14",
    "target": "node-1794537853360-lz5b",
    "sourceHandle": "right",
    "targetHandle": "left",
    "type": "default"
  },
  {
    "id": "edge-1794538148377-hdww",
    "source": "node-1794537853360-lz5b",
    "target": "node-1794538086068-8as8",
    "sourceHandle": "bottom",
    "targetHandle": "top",
    "type": "branch-yes",
    "label": "PPA"
  },
  {
    "id": "edge-1794538168986-wjni",
    "source": "node-1794537853360-lz5b",
    "target": "node-1-17",
    "sourceHandle": "right-bottom",
    "targetHandle": "left",
    "type": "branch-no",
    "label": "ไม่สนใจ",
    "color": "#e11d48",
    "labelRatio": 0.6461,
    "waypoints": [
      {
        "x": 3584,
        "y": 836
      },
      {
        "x": 3684,
        "y": 836
      },
      {
        "x": 3684,
        "y": 1289
      },
      {
        "x": 4031,
        "y": 1289
      }
    ],
    "routeType": "custom"
  },
  {
    "id": "edge-1794538279741-sne8",
    "source": "node-1794538086068-8as8",
    "target": "node-1794538239922-yys8",
    "sourceHandle": "right",
    "targetHandle": "left",
    "type": "default"
  },
  {
    "id": "edge-1794538310877-ozzn",
    "source": "node-1794538239922-yys8",
    "target": "node-1-17",
    "sourceHandle": "bottom",
    "targetHandle": "left-top",
    "type": "branch-no",
    "label": "ไม่เข้าเกณฑ์",
    "color": "#e11d48"
  },
  {
    "id": "edge-1794538324661-z4ik",
    "source": "node-1794538239922-yys8",
    "target": "node-1794538086068-8as8",
    "sourceHandle": "top",
    "targetHandle": "top-left",
    "type": "loopback",
    "label": "ขอข้อมเพิ่มเติม",
    "color": "#d97706"
  },
  {
    "id": "edge-1794538413602-pbt5",
    "source": "node-1794538239922-yys8",
    "target": "node-1794538381978-o8xa",
    "sourceHandle": "right",
    "targetHandle": "left",
    "type": "branch-yes",
    "label": "ผ่าน"
  },
  {
    "id": "edge-1794538499850-x304",
    "source": "node-1794538381978-o8xa",
    "target": "node-1794538443271-3ut7",
    "sourceHandle": "right",
    "targetHandle": "left",
    "type": "default"
  },
  {
    "id": "edge-1794538568487-slde",
    "source": "node-1794538443271-3ut7",
    "target": "node-1794538086068-8as8",
    "sourceHandle": "top",
    "targetHandle": "top-right",
    "type": "loopback",
    "label": "ขอข้อมูลเพิ่มเติม(ในกรณีข้อมูลไม่ครบ)",
    "color": "#d97706",
    "labelRatio": 0.4578
  },
  {
    "id": "edge-1794538788308-fwux",
    "source": "node-1794537853360-lz5b",
    "target": "node-1794538851282-ulcu",
    "sourceHandle": "right",
    "targetHandle": "left",
    "type": "branch-yes",
    "label": "ซื้อเอง/สินเชื่อ"
  },
  {
    "id": "edge-1794538815084-rcz9",
    "source": "node-1794538443271-3ut7",
    "target": "node-1794538851282-ulcu",
    "sourceHandle": "right",
    "targetHandle": "bottom",
    "type": "branch-yes",
    "label": "ผ่าน"
  },
  {
    "id": "edge-1794538913057-3clw",
    "source": "node-1794538851282-ulcu",
    "target": "node-1-19",
    "sourceHandle": "right",
    "targetHandle": "left",
    "type": "branch-yes",
    "label": "สนใจ",
    "color": "#059669"
  },
  {
    "id": "edge-1794538936547-ne9j",
    "source": "node-1794538851282-ulcu",
    "target": "node-1-17",
    "sourceHandle": "bottom-right",
    "targetHandle": "top",
    "type": "branch-no",
    "label": "ไม่สนใจ",
    "color": "#e11d48",
    "labelRatio": 0.3582,
    "waypoints": [
      {
        "x": 3979,
        "y": 865
      },
      {
        "x": 3979,
        "y": 1052
      },
      {
        "x": 4146,
        "y": 1052
      },
      {
        "x": 4146,
        "y": 1239
      }
    ],
    "routeType": "custom"
  },
  {
    "id": "edge-1794538974285-jyez",
    "source": "node-1794538443271-3ut7",
    "target": "node-1-17",
    "sourceHandle": "bottom-left",
    "targetHandle": "right",
    "type": "branch-no",
    "label": "ไม่ผ่าน",
    "color": "#e11d48"
  }
];

export const SECTION_1_SCENARIOS: Scenario[] = [
  {
    id: 'scenario-ppa-happy',
    title: 'เส้นทาง Solar PPA (ETHOZ) -> ผ่านเบื้องต้น -> สำรวจหน้างาน (ส่งต่อ Section 2)',
    titleEn: 'Solar PPA (ETHOZ) Happy Path to Site Survey',
    description: 'ลูกค้าเลือก Solar PPA -> รวบรวมข้อมูลครบถ้วน -> ส่งให้ ETHOZ พิจารณาเบื้องต้น (SLA 1-2 วันทำการ) -> ผ่านเบื้องต้น -> นัดสำรวจหน้างานและส่งข้อมูลต่อ Section 2',
    outcome: 'success',
    steps: [
      { nodeId: 'node-1-1', note: 'ลูกค้ากรอกข้อมูลผ่าน Form' },
      { nodeId: 'node-1-2', note: 'เข้าสู่ CRM ทันที' },
      { nodeId: 'node-1-9', note: 'Auto-assign ตาม Rule-based ส่ง Sales Engineer รับ Lead' },
      { nodeId: 'node-1-10', note: 'Sales Engineer ติดต่อลูกค้าภายใน SLA 20 นาที' },
      { nodeId: 'node-1-11', note: 'ติดต่อลูกค้าได้สำเร็จ', decisionChoice: 'ติดต่อได้' },
      { nodeId: 'node-1-12', note: 'อัปเดต Status ใน CRM' },
      { nodeId: 'node-1-14', note: 'แจ้งรายละเอียดผ่าน Sales deck' },
      { nodeId: 'node-1794537853360-lz5b', note: 'ลูกค้าเลือกรูปแบบ Solar PPA', decisionChoice: 'Solar PPA' },
      { nodeId: 'node-1794538086068-8as8', note: 'รวบรวม 3 ข้อมูลหลัก (เลขทะเบียนนิติบุคคล, ประเภทธุรกิจ, kWp)' },
      { nodeId: 'node-1794538239922-yys8', note: 'ข้อมูลครบถ้วนและขนาดระบบ >= 30 kWp', decisionChoice: 'ครบและเข้าเกณฑ์' },
      { nodeId: 'node-1794538381978-o8xa', note: 'ส่งข้อมูลให้ ETHOZ พิจารณาเบื้องต้น (SLA 1-2 วันทำการ)' },
      { nodeId: 'node-1794538443271-3ut7', note: 'ผลพิจารณาเบื้องต้นจาก ETHOZ ผ่าน', decisionChoice: 'ผ่านเบื้องต้น' },
      { nodeId: 'node-1794538851282-ulcu', note: 'ลูกค้าสนใจสำรวจหน้างาน', decisionChoice: 'สนใจ' },
      { nodeId: 'node-1-19', note: 'อยู่ใน Criteria ที่ควรไปสำรวจหน้างาน', decisionChoice: 'ใช่' },
      { nodeId: 'node-1-20', note: 'ลง Calendar วันนัดสำรวจ ใน Pancake CRM' },
      { nodeId: 'node-1-22', note: 'สำรวจหน้างาน' },
      { nodeId: 'node-1-23', note: 'ส่งข้อมูล Site Survey เข้าระบบภายใน 1 วันทำการ (ต่อ Section 2)' },
    ],
  },
  {
    id: 'scenario-form-happy',
    title: 'เส้นทาง ซื้อเอง/สินเชื่อ -> สำรวจหน้างาน (ส่งต่อ Section 2)',
    titleEn: 'Direct Purchase / Hire Purchase Path to Site Survey',
    description: 'ลูกค้าเลือกรูปแบบซื้อเอง/สินเชื่อ -> นัดสำรวจหน้างานและส่งข้อมูลต่อ Section 2',
    outcome: 'success',
    steps: [
      { nodeId: 'node-1-1', note: 'ลูกค้ากรอกข้อมูลผ่าน Form' },
      { nodeId: 'node-1-2', note: 'เข้าสู่ CRM ทันที' },
      { nodeId: 'node-1-9', note: 'Auto-assign ตาม Rule-based ส่ง Sales Engineer รับ Lead' },
      { nodeId: 'node-1-10', note: 'Sales Engineer ติดต่อลูกค้าภายใน SLA 20 นาที' },
      { nodeId: 'node-1-11', note: 'ติดต่อลูกค้าได้สำเร็จ', decisionChoice: 'ติดต่อได้' },
      { nodeId: 'node-1-12', note: 'อัปเดต Status ใน CRM' },
      { nodeId: 'node-1-14', note: 'แจ้งรายละเอียดผ่าน Sales deck' },
      { nodeId: 'node-1794537853360-lz5b', note: 'ลูกค้าเลือก ซื้อเอง/สินเชื่อ', decisionChoice: 'ซื้อเอง/สินเชื่อ' },
      { nodeId: 'node-1794538851282-ulcu', note: 'ลูกค้าสนใจสำรวจหน้างาน', decisionChoice: 'สนใจ' },
      { nodeId: 'node-1-19', note: 'อยู่ใน Criteria ที่ควรไปสำรวจหน้างาน', decisionChoice: 'ใช่' },
      { nodeId: 'node-1-20', note: 'ลง Calendar วันนัดสำรวจ ใน Pancake CRM' },
      { nodeId: 'node-1-22', note: 'สำรวจหน้างาน' },
      { nodeId: 'node-1-23', note: 'ส่งข้อมูล Site Survey เข้าระบบภายใน 1 วันทำการ (ต่อ Section 2)' },
    ],
  },
  {
    id: 'scenario-ppa-fallback',
    title: 'เส้นทาง PPA ไม่ผ่าน/ไม่เข้าเกณฑ์ -> เสนอทางเลือกอื่น (ซื้อเอง/สินเชื่อ)',
    titleEn: 'PPA Non-eligible / Rejected -> Fallback to Direct Purchase',
    description: 'กรณี PPA ไม่ผ่านหรือขนาดระบบต่ำกว่า 30 kWp ให้ระบบวนกลับไปเสนอทางเลือกอื่น (ซื้อเอง/สินเชื่อ) ที่ Node 1.16 ไม่ไป Loss อัตโนมัติ',
    outcome: 'success',
    steps: [
      { nodeId: 'node-1-14', note: 'แจ้งรายละเอียดผ่าน Sales deck' },
      { nodeId: 'node-1794537853360-lz5b', note: 'ลูกค้าสนใจ Solar PPA', decisionChoice: 'Solar PPA' },
      { nodeId: 'node-1794538086068-8as8', note: 'รวบรวมข้อมูล PPA' },
      { nodeId: 'node-1794538239922-yys8', note: 'ไม่เข้าเกณฑ์ PPA (< 30 kWp)', decisionChoice: 'ไม่เข้าเกณฑ์ (เสนอทางเลือกอื่น)' },
      { nodeId: 'node-1-14', note: 'วนกลับมาแจ้งทางเลือกการซื้อระบบเองหรือสินเชื่อ Hire Purchase' },
      { nodeId: 'node-1794537853360-lz5b', note: 'ลูกค้าเปลี่ยนใจมาเลือก ซื้อเอง/สินเชื่อ', decisionChoice: 'ซื้อเอง/สินเชื่อ' },
      { nodeId: 'node-1794538851282-ulcu', note: 'ลูกค้าสนใจสำรวจหน้างาน', decisionChoice: 'สนใจ' },
      { nodeId: 'node-1-19', note: 'อยู่ใน Criteria สำรวจหน้างาน', decisionChoice: 'ใช่' },
      { nodeId: 'node-1-20', note: 'ลง Calendar วันนัดสำรวจ ใน Pancake CRM' },
    ],
  },
  {
    id: 'scenario-retry-loop',
    title: 'เส้นทางติดต่อไม่ได้ -> Retry ภายใน X วัน -> เกิน X ครั้ง (จบ)',
    titleEn: 'Unreachable & Retry Loop Path',
    description: 'Sales Engineer ติดต่อลูกค้าไม่ได้ -> รอติดต่อใหม่ภายใน X วัน -> ติดต่อซ้ำเกิน X ครั้ง -> อัปเดต Status จบกระบวนการ',
    outcome: 'no-contact',
    steps: [
      { nodeId: 'node-1-1', note: 'Lead Submit ผ่าน Form' },
      { nodeId: 'node-1-2', note: 'เข้าสู่ CRM ทันที' },
      { nodeId: 'node-1-9', note: 'Auto-assign ส่ง Sales Engineer รับ Lead' },
      { nodeId: 'node-1-10', note: 'Sales Engineer ติดต่อลูกค้าภายใน SLA 20 นาที' },
      { nodeId: 'node-1-11', note: 'ติดต่อไม่ได้', decisionChoice: 'ติดต่อไม่ได้' },
      { nodeId: 'node-1-13', note: 'SLA ติดต่อใหม่ภายใน X วัน (Retry ตามรอบที่กำหนด)' },
      { nodeId: 'node-1-15', note: 'ยังไม่เกิน X ครั้ง - ลองใหม่', decisionChoice: 'ยังไม่เกิน - ลองใหม่' },
      { nodeId: 'node-1-11', note: 'ลองติดต่ออีกครั้งแต่ยังติดต่อไม่ได้', decisionChoice: 'ติดต่อไม่ได้' },
      { nodeId: 'node-1-13', note: 'SLA ติดต่อใหม่ภายใน X วัน' },
      { nodeId: 'node-1-15', note: 'ติดต่อซ้ำเกิน X ครั้ง', decisionChoice: 'เกิน X ครั้ง' },
      { nodeId: 'node-1-16', note: 'อัปเดต Status: ติดต่อไม่ได้เกิน X ครั้ง (จบ)' },
    ],
  },
];
