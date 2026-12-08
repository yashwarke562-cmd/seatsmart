import type { RoomCsvInput, StudentCsvInput, TeacherCsvInput } from "@/lib/csv/schemas";

export interface DemoDataset {
  students: StudentCsvInput[];
  rooms: RoomCsvInput[];
  teachers: TeacherCsvInput[];
}

/**
 * Deterministic campus dataset:
 * - 200 students across 2 exam slots (100 in Morning FN, 100 in Afternoon AN) and 5 subjects
 * - 6 exam halls (total capacity 144 per slot -> comfortable slack for checkerboard separation)
 * - 10 faculty invigilators with balanced slot availability
 */
export function generateDemoCampusData(): DemoDataset {
  const rooms: RoomCsvInput[] = [
    { roomCode: "AB1-101", building: "Academic Block 1", rows: 5, cols: 6, capacity: 30 },
    { roomCode: "AB1-102", building: "Academic Block 1", rows: 5, cols: 6, capacity: 30 },
    { roomCode: "AB2-201", building: "Academic Block 2", rows: 4, cols: 6, capacity: 24 },
    { roomCode: "AB2-202", building: "Academic Block 2", rows: 4, cols: 6, capacity: 24 },
    { roomCode: "LH-301", building: "Lecture Hall Complex", rows: 4, cols: 5, capacity: 20 },
    { roomCode: "LH-302", building: "Lecture Hall Complex", rows: 4, cols: 4, capacity: 16 }
  ];

  const teachers: TeacherCsvInput[] = [
    {
      employeeId: "FAC-101",
      name: "Dr. Ananya Rao",
      department: "CSE",
      email: "ananya.rao@seatsmart.edu",
      availableSlots: "ALL",
      maxDuties: 6
    },
    {
      employeeId: "FAC-102",
      name: "Prof. Vikram Mehta",
      department: "ECE",
      email: "vikram.mehta@seatsmart.edu",
      availableSlots: "ALL",
      maxDuties: 6
    },
    {
      employeeId: "FAC-103",
      name: "Dr. Priya Nair",
      department: "ME",
      email: "priya.nair@seatsmart.edu",
      availableSlots: "ALL",
      maxDuties: 6
    },
    {
      employeeId: "FAC-104",
      name: "Prof. Arjun Kulkarni",
      department: "MATH",
      email: "arjun.kulkarni@seatsmart.edu",
      availableSlots: "ALL",
      maxDuties: 6
    },
    {
      employeeId: "FAC-105",
      name: "Dr. Neha Sharma",
      department: "PHY",
      email: "neha.sharma@seatsmart.edu",
      availableSlots: "ALL",
      maxDuties: 6
    },
    {
      employeeId: "FAC-106",
      name: "Prof. Rohan Verma",
      department: "CSE",
      email: "rohan.verma@seatsmart.edu",
      availableSlots: "ALL",
      maxDuties: 6
    },
    {
      employeeId: "FAC-107",
      name: "Dr. Kavita Iyer",
      department: "ECE",
      email: "kavita.iyer@seatsmart.edu",
      availableSlots: "ALL",
      maxDuties: 6
    },
    {
      employeeId: "FAC-108",
      name: "Prof. Siddharth Joshi",
      department: "ME",
      email: "siddharth.joshi@seatsmart.edu",
      availableSlots: "ALL",
      maxDuties: 6
    },
    {
      employeeId: "FAC-109",
      name: "Dr. Meera Krishnan",
      department: "MATH",
      email: "meera.krishnan@seatsmart.edu",
      availableSlots: "2026-12-15:09:30-12:30;2026-12-15:14:00-17:00",
      maxDuties: 6
    },
    {
      employeeId: "FAC-110",
      name: "Prof. Kabir Das",
      department: "PHY",
      email: "kabir.das@seatsmart.edu",
      availableSlots: "ALL",
      maxDuties: 6
    }
  ];

  const subjectsSlot1 = [
    { code: "CS101", dept: "CSE" },
    { code: "EC102", dept: "ECE" },
    { code: "ME103", dept: "ME" },
    { code: "MA104", dept: "MATH" },
    { code: "PH105", dept: "PHY" }
  ];

  const subjectsSlot2 = [
    { code: "CS201", dept: "CSE" },
    { code: "EC202", dept: "ECE" },
    { code: "ME203", dept: "ME" },
    { code: "MA204", dept: "MATH" },
    { code: "CH205", dept: "CHEM" }
  ];

  const firstNames = [
    "Aarav",
    "Diya",
    "Ishaan",
    "Sanya",
    "Riya",
    "Vivaan",
    "Anika",
    "Karthik",
    "Nandini",
    "Aditya"
  ];
  const lastNames = [
    "Sharma",
    "Patel",
    "Reddy",
    "Gupta",
    "Nair",
    "Singh",
    "Bhat",
    "Desai",
    "Mishra",
    "Sen"
  ];

  const students: StudentCsvInput[] = [];

  for (let i = 0; i < 200; i++) {
    const num = String(i + 1).padStart(3, "0");
    const isSlot1 = i < 100;
    const pool = isSlot1 ? subjectsSlot1 : subjectsSlot2;
    const subj = pool[i % pool.length]!;
    const first = firstNames[i % firstNames.length]!;
    const last = lastNames[Math.floor(i / firstNames.length) % lastNames.length]!;

    students.push({
      rollNumber: `CS2026-${num}`,
      name: `${first} ${last}`,
      department: subj.dept,
      subjectCode: subj.code,
      examDate: "2026-12-15",
      examSlot: isSlot1 ? "09:30-12:30" : "14:00-17:00"
    });
  }

  return { students, rooms, teachers };
}
