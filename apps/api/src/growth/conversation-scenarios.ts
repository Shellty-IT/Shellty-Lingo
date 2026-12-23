import type {
  ConversationScenario,
  CourseLanguage,
} from "@shellty/api-contracts";

export const conversationScenarios: Record<
  CourseLanguage,
  ConversationScenario[]
> = {
  en: [
    {
      id: "cafe",
      category: "everyday",
      title: "At a café",
      description: "Order a drink and ask about the menu.",
      briefing:
        "Today's menu includes espresso (£2.50), cappuccino (£3.80) and tea (£2.20). Oat milk costs 50p extra. Food is served until 3 p.m., and every order can be prepared to take away.",
      learnerRole:
        "You are a customer ordering a drink and something small to eat.",
      objectives: [
        "Choose an item and size.",
        "Ask about an ingredient or extra charge.",
        "Confirm whether the order is for here or takeaway.",
      ],
      openingLine: "Hello! What would you like to order?",
      role: "barista",
      level: "A1",
      estimatedMinutes: 5,
    },
    {
      id: "hotel",
      category: "everyday",
      title: "Hotel check-in",
      description: "Check in and ask one practical question.",
      briefing:
        "Your reservation is under Alex Nowak for two nights in a single room. Breakfast is served from 7 to 10 a.m., checkout is at 11 a.m. and Wi-Fi is included in the room price.",
      learnerRole: "You are the guest arriving at the hotel in the evening.",
      objectives: [
        "Confirm the reservation details.",
        "Ask about breakfast or Wi-Fi.",
        "Check the checkout time.",
      ],
      openingLine: "Good evening. Do you have a reservation?",
      role: "receptionist",
      level: "A2",
      estimatedMinutes: 7,
    },
    {
      id: "business-status",
      category: "business",
      title: "Project status meeting",
      description: "Give an update, flag a risk and agree on next steps.",
      briefing:
        "The mobile checkout project is planned for Friday. The API integration is complete, but testing is two days late because the supplier's sandbox was unavailable. One additional tester could protect the launch date.",
      learnerRole: "You are the project lead reporting to the project manager.",
      objectives: [
        "Summarize completed work.",
        "Explain the delay and its impact.",
        "Recommend a concrete next step.",
      ],
      openingLine: "Let's start with your update. How is the project going?",
      role: "project manager",
      level: "A2",
      estimatedMinutes: 8,
    },
    {
      id: "it-support-a1",
      category: "it",
      title: "IT support desk",
      description: "Report a login problem and answer diagnostic questions.",
      briefing:
        "Your account became locked after several password attempts. The login page shows error E401. The password-reset link has expired, but you can still access your company email.",
      learnerRole: "You are an employee asking the support engineer for help.",
      objectives: [
        "Describe the symptoms and error code.",
        "Explain what you have already tried.",
        "Confirm how support can verify your identity.",
      ],
      openingLine: "IT support. Can you describe the login problem?",
      role: "support engineer",
      level: "A1",
      estimatedMinutes: 6,
    },
    {
      id: "it-sprint-a2",
      category: "it",
      title: "Sprint stand-up",
      description: "Explain progress, blockers and your next task.",
      briefing:
        "Yesterday you finished the new login screen and opened a code review. Today you plan to add tests. You are blocked because the authentication API documentation is incomplete.",
      learnerRole: "You are a developer giving a short stand-up update.",
      objectives: [
        "Say what you completed yesterday.",
        "Describe the blocker.",
        "State today's next task and needed help.",
      ],
      openingLine: "Good morning. What did you work on yesterday?",
      role: "scrum master",
      level: "A2",
      estimatedMinutes: 7,
    },
    {
      id: "it-incident-b1",
      category: "it",
      title: "Production incident",
      description: "Communicate impact, mitigation and a technical trade-off.",
      briefing:
        "At 09:20, release 4.7.2 caused checkout errors for about 18% of customers in the EU region. The team started a rollback at 09:32; the error rate is falling, but payment confirmations remain delayed. The next customer update is due at 10:00.",
      learnerRole:
        "You are the service owner reporting to the incident commander.",
      objectives: [
        "State who is affected and how.",
        "Explain the rollback and current recovery.",
        "Propose the content of the next customer update.",
      ],
      openingLine: "Give me a concise impact update. What is affected?",
      role: "incident commander",
      level: "B1",
      estimatedMinutes: 10,
    },
    {
      id: "business-negotiation-b2",
      category: "business",
      title: "Contract negotiation",
      description:
        "Clarify constraints, make a conditional offer and reach a compromise.",
      briefing:
        "The supplier proposes €48,000 and a 12-month support period. Your budget limit is €45,000, while your team needs 18 months of support. Delivery by 30 September is more important than a small price reduction.",
      learnerRole:
        "You represent the buyer in a negotiation with the supplier.",
      objectives: [
        "Clarify the price and support constraints.",
        "Make a conditional offer.",
        "Find a compromise without moving the delivery date.",
      ],
      openingLine:
        "Let's discuss the contract. Which constraint should we address first?",
      role: "procurement manager",
      level: "B2",
      estimatedMinutes: 12,
    },
    {
      id: "it-architecture-b2",
      category: "it",
      title: "Architecture review",
      description:
        "Defend a design, discuss trade-offs and respond to technical objections.",
      briefing:
        "The proposed design uses an event queue between checkout and fulfilment. It improves resilience during traffic spikes, but adds operational complexity and can delay updates by up to 30 seconds. The current synchronous integration fails when fulfilment is unavailable.",
      learnerRole: "You are the architect presenting the proposed design.",
      objectives: [
        "Explain why the event queue was chosen.",
        "Discuss latency and operational complexity.",
        "Respond to a failure-mode objection.",
      ],
      openingLine: "Walk me through the design decision you want us to review.",
      role: "principal engineer",
      level: "B2",
      estimatedMinutes: 12,
    },
  ],
  th: [
    {
      id: "cafe",
      category: "everyday",
      title: "ที่ร้านกาแฟ",
      description: "สั่งเครื่องดื่มโดยใช้คำลงท้ายสุภาพให้เหมาะสม",
      briefing:
        "เมนูวันนี้มีกาแฟร้อน 60 บาท ชาเย็น 55 บาท และน้ำส้ม 50 บาท นมโอ๊ตเพิ่ม 15 บาท และสั่งกลับบ้านได้ทุกเมนู",
      learnerRole: "คุณเป็นลูกค้าที่ต้องการสั่งเครื่องดื่มอย่างสุภาพ",
      objectives: [
        "เลือกเครื่องดื่มและขนาด",
        "ถามราคาเพิ่มเติมหรือส่วนผสม",
        "บอกว่าจะดื่มที่ร้านหรือรับกลับบ้าน",
      ],
      openingLine: "สวัสดีครับ/ค่ะ รับเครื่องดื่มอะไรดีครับ/คะ",
      role: "barista",
      level: "A1",
      estimatedMinutes: 5,
    },
    {
      id: "market",
      category: "everyday",
      title: "ที่ตลาด",
      description: "ถามราคาและจำนวนที่ตลาด",
      briefing:
        "มะม่วงกิโลกรัมละ 80 บาท กล้วยหวีละ 45 บาท และมังคุดกิโลกรัมละ 120 บาท ถ้าซื้อมะม่วงสองกิโลกรัมลด 10 บาท",
      learnerRole: "คุณเป็นลูกค้าที่ตลาดและต้องการซื้อผลไม้",
      objectives: [
        "ถามราคาและจำนวน",
        "ขอส่วนลดอย่างสุภาพ",
        "ยืนยันรายการและราคารวม",
      ],
      openingLine: "สวัสดีครับ/ค่ะ วันนี้รับอะไรดีครับ/คะ",
      role: "seller",
      level: "A1",
      estimatedMinutes: 6,
    },
    {
      id: "business-status",
      category: "business",
      title: "ประชุมติดตามสถานะโครงการ",
      description: "รายงานความคืบหน้า แจ้งความเสี่ยง และตกลงขั้นตอนถัดไป",
      briefing:
        "โครงการ checkout บนมือถือมีกำหนดเปิดวันศุกร์ การเชื่อมต่อ API เสร็จแล้ว แต่การทดสอบช้ากว่าแผนสองวันเพราะระบบ sandbox ของผู้ให้บริการใช้งานไม่ได้ การเพิ่มผู้ทดสอบหนึ่งคนจะช่วยรักษากำหนดการได้",
      learnerRole: "คุณเป็นหัวหน้าโครงการที่กำลังรายงานต่อผู้จัดการโครงการ",
      objectives: [
        "สรุปงานที่เสร็จแล้ว",
        "อธิบายความล่าช้าและผลกระทบ",
        "เสนอขั้นตอนถัดไปที่ชัดเจน",
      ],
      openingLine:
        "เริ่มจากรายงานความคืบหน้ากันนะครับ/คะ โครงการเป็นอย่างไรบ้าง",
      role: "ผู้จัดการโครงการ",
      level: "A2",
      estimatedMinutes: 8,
    },
    {
      id: "it-support-a1",
      category: "it",
      title: "ศูนย์ช่วยเหลือไอที",
      description: "แจ้งปัญหาการเข้าสู่ระบบและตอบคำถามวิเคราะห์เบื้องต้น",
      briefing:
        "บัญชีของคุณถูกล็อกหลังจากใส่รหัสผ่านผิดหลายครั้ง หน้าเข้าสู่ระบบแสดงข้อผิดพลาด E401 ลิงก์รีเซ็ตรหัสผ่านหมดอายุแล้ว แต่คุณยังเข้าอีเมลบริษัทได้",
      learnerRole: "คุณเป็นพนักงานที่ติดต่อวิศวกรซัพพอร์ตเพื่อขอความช่วยเหลือ",
      objectives: [
        "อธิบายอาการและรหัสข้อผิดพลาด",
        "บอกสิ่งที่ลองทำแล้ว",
        "ยืนยันวิธีตรวจสอบตัวตน",
      ],
      openingLine:
        "ศูนย์ช่วยเหลือไอทีครับ/ค่ะ ช่วยอธิบายปัญหาการเข้าสู่ระบบได้ไหม",
      role: "วิศวกรซัพพอร์ต",
      level: "A1",
      estimatedMinutes: 6,
    },
    {
      id: "it-sprint-a2",
      category: "it",
      title: "ประชุมสแตนด์อัปของสปรินต์",
      description: "อธิบายความคืบหน้า อุปสรรค และงานถัดไป",
      briefing:
        "เมื่อวานคุณทำหน้าจอเข้าสู่ระบบเสร็จและส่ง code review แล้ว วันนี้จะเพิ่มการทดสอบ แต่ยังติดปัญหาเพราะเอกสาร authentication API ไม่ครบถ้วน",
      learnerRole: "คุณเป็นนักพัฒนาที่รายงานสั้น ๆ ในการประชุมสแตนด์อัป",
      objectives: [
        "บอกงานที่เสร็จเมื่อวาน",
        "อธิบายอุปสรรค",
        "บอกงานวันนี้และความช่วยเหลือที่ต้องการ",
      ],
      openingLine: "เมื่อวานคุณทำอะไรไปบ้างครับ/คะ",
      role: "scrum master",
      level: "A2",
      estimatedMinutes: 7,
    },
    {
      id: "it-incident-b1",
      category: "it",
      title: "เหตุขัดข้องในระบบ production",
      description: "สื่อสารผลกระทบ การลดผลกระทบ และทางเลือกทางเทคนิค",
      briefing:
        "เวลา 09:20 release 4.7.2 ทำให้ลูกค้าประมาณ 18% ในภูมิภาค EU ชำระเงินไม่ได้ ทีมเริ่ม rollback เวลา 09:32 อัตราข้อผิดพลาดกำลังลดลง แต่การยืนยันการชำระเงินยังล่าช้า ต้องอัปเดตลูกค้าอีกครั้งเวลา 10:00",
      learnerRole: "คุณเป็นเจ้าของบริการที่รายงานต่อผู้ควบคุม incident",
      objectives: [
        "ระบุผู้ได้รับผลกระทบและลักษณะของปัญหา",
        "อธิบายการ rollback และสถานะการฟื้นตัว",
        "เสนอเนื้อหาสำหรับการอัปเดตลูกค้าครั้งถัดไป",
      ],
      openingLine: "ช่วยสรุปผลกระทบสั้น ๆ ตอนนี้ส่วนใดใช้งานไม่ได้บ้าง",
      role: "ผู้ควบคุม incident",
      level: "B1",
      estimatedMinutes: 10,
    },
  ],
};
