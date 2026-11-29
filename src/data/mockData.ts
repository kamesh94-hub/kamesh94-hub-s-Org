import { CampusEvent, Venue, Registration, AppNotification, User } from '../types';

export const INITIAL_USERS: User[] = [
  {
    id: 'user_admin',
    name: 'Dr. Rajesh Sharma',
    email: 'dean.academics@campusflow.edu',
    role: 'admin',
    department: 'Office of the Dean & Academic Affairs',
    avatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150&auto=format&fit=crop&q=80',
    designation: 'Dean of Student Affairs',
    phone: '+1 (555) 019-2834',
    registeredEvents: []
  },
  {
    id: 'user_faculty',
    name: 'Prof. Ananya Sen',
    email: 'ananya.sen@cse.campusflow.edu',
    role: 'faculty',
    department: 'Computer Science & Engineering',
    avatar: 'https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?w=150&auto=format&fit=crop&q=80',
    designation: 'Associate Professor & Event Convenor',
    phone: '+1 (555) 019-5821',
    registeredEvents: []
  },
  {
    id: 'user_student',
    name: 'Aarav Patel',
    email: 'aarav.patel@student.campusflow.edu',
    role: 'student',
    department: 'Artificial Intelligence & Data Science',
    avatar: 'https://images.unsplash.com/photo-1539571696357-5a69c17a67c6?w=150&auto=format&fit=crop&q=80',
    studentId: '2024-AIDS-042',
    phone: '+1 (555) 019-9942',
    registeredEvents: ['evt_1', 'evt_3', 'evt_6']
  }
];

export const INITIAL_VENUES: Venue[] = [
  {
    id: 'v_1',
    name: 'Dr. APJ Abdul Kalam Grand Auditorium',
    building: 'Central Administrative Complex',
    capacity: 850,
    facilities: ['Acoustic Sound System', 'Stage Lighting', 'Dual Projectors', 'VIP Greenroom', 'Central AC'],
    currentStatus: 'available',
    image: 'https://images.unsplash.com/photo-1517457373958-b7bdd4587205?w=600&auto=format&fit=crop&q=80',
    incharge: 'Mr. Ramesh Kulkarni',
    contactNumber: 'Ext. 4012'
  },
  {
    id: 'v_2',
    name: 'Alan Turing Computing Innovation Hall',
    building: 'CS & IT Technology Tower',
    capacity: 260,
    facilities: ['High-speed Gigabit LAN', 'Podium Mic', 'Video Wall', 'Smart Boards', 'Power sockets at all seats'],
    currentStatus: 'reserved',
    image: 'https://images.unsplash.com/photo-1505373877841-8d25f7d46678?w=600&auto=format&fit=crop&q=80',
    incharge: 'Dr. P. Sundaram',
    contactNumber: 'Ext. 2210'
  },
  {
    id: 'v_3',
    name: 'Sir CV Raman Executive Seminar Hall',
    building: 'Science & Humanities Wing',
    capacity: 180,
    facilities: ['Dolby 5.1 Audio', '4K Laser Projector', 'Interactive Whiteboard', 'Executive Seating'],
    currentStatus: 'available',
    image: 'https://images.unsplash.com/photo-1492684223066-81342ee5ff30?w=600&auto=format&fit=crop&q=80',
    incharge: 'Mrs. Deepa Menon',
    contactNumber: 'Ext. 3105'
  },
  {
    id: 'v_4',
    name: 'Olympic Indoor Sports Complex',
    building: 'Athletic Pavilion',
    capacity: 1200,
    facilities: ['Maple Wood Court', 'Electronic Scoreboard', 'PA Announcement System', 'First Aid Station'],
    currentStatus: 'available',
    image: 'https://images.unsplash.com/photo-1534438327276-14e5300c3a48?w=600&auto=format&fit=crop&q=80',
    incharge: 'Coach Vikram Rathore',
    contactNumber: 'Ext. 5501'
  },
  {
    id: 'v_5',
    name: 'Open Air Amphitheatre',
    building: 'Campus Quadrangle Garden',
    capacity: 1500,
    facilities: ['Open Stage', 'High Lumen Floodlights', 'Surround Sound Line Array', 'Tiered Grass Seating'],
    currentStatus: 'available',
    image: 'https://images.unsplash.com/photo-1470225620780-dba8ba36b745?w=600&auto=format&fit=crop&q=80',
    incharge: 'Mr. Arvind Joshi',
    contactNumber: 'Ext. 1109'
  },
  {
    id: 'v_6',
    name: 'Mech Innovation & Robotics Studio',
    building: 'Mechanical Engineering Block B',
    capacity: 120,
    facilities: ['3D Printers', 'Heavy Workbench', 'Safety Ventilation', 'High Voltage Sockets'],
    currentStatus: 'maintenance',
    image: 'https://images.unsplash.com/photo-1581092160607-ee22621dd758?w=600&auto=format&fit=crop&q=80',
    incharge: 'Prof. K. Venkatesh',
    contactNumber: 'Ext. 6420'
  }
];

const futureDate = (daysFromNow: number) => {
  const d = new Date();
  d.setDate(d.getDate() + daysFromNow);
  return d.toISOString().slice(0, 10);
};

export const INITIAL_EVENTS: CampusEvent[] = [
  {
    id: 'evt_1',
    title: 'HackCampus 2026: 36-Hour National AI Hackathon',
    department: 'Computer Science & Engineering',
    category: 'Hackathon',
    date: futureDate(5),
    startTime: '09:00',
    endTime: '21:00',
    expectedAttendance: 240,
    maxCapacity: 260,
    registeredCount: 218,
    venueId: 'v_2',
    venueName: 'Alan Turing Computing Innovation Hall',
    description: 'Premier inter-collegiate hackathon challenging student engineers to build agentic AI, climate-tech solutions, and decentralized applications. High-profile mentor panels and $5,000 prize pool.',
    equipment: ['High-speed Gigabit LAN', 'Podium Mic', 'Video Wall', 'Extra Power Extension Boards', 'Midnight Refreshment Area'],
    facultyCoordinator: 'Prof. Ananya Sen',
    facultyEmail: 'ananya.sen@cse.campusflow.edu',
    organizer: 'CSE Developer Club',
    status: 'approved',
    allowCancellation: true,
    bannerUrl: 'https://images.unsplash.com/photo-1504384308090-c894fdcc538d?w=800&auto=format&fit=crop&q=80',
    budget: 3500,
    createdAt: futureDate(-10),
    tags: ['AI', 'Coding', 'Innovation', 'Prizes']
  },
  {
    id: 'evt_2',
    title: 'Spandan 2026: Annual Inter-College Cultural Gala',
    department: 'Student Affairs & Cultural Committee',
    category: 'Cultural',
    date: futureDate(9),
    startTime: '17:30',
    endTime: '22:00',
    expectedAttendance: 1400,
    maxCapacity: 1500,
    registeredCount: 980,
    venueId: 'v_5',
    venueName: 'Open Air Amphitheatre',
    description: 'The flagship celebration of music, street play, choreography, battle of the bands, and celebrity DJ night showcasing campus talent across 15 universities.',
    equipment: ['Surround Sound Line Array', 'Stage Lighting', 'Smoke Machines', 'VIP Backstage Passes', 'Security Barricades'],
    facultyCoordinator: 'Dr. Meenakshi Sundaram',
    facultyEmail: 'meenakshi.s@campusflow.edu',
    organizer: 'Fine Arts & Music Society',
    status: 'pending',
    bannerUrl: 'https://images.unsplash.com/photo-1492684223066-81342ee5ff30?w=800&auto=format&fit=crop&q=80',
    budget: 8500,
    createdAt: futureDate(-5),
    tags: ['Music', 'Dance', 'Festival', 'Celebration']
  },
  {
    id: 'evt_3',
    title: 'Frontiers of Quantum Computing & Photonic Circuits',
    department: 'Electronics & Communication',
    category: 'Guest Lecture',
    date: futureDate(7),
    startTime: '11:00',
    endTime: '13:00',
    expectedAttendance: 160,
    maxCapacity: 180,
    registeredCount: 155,
    venueId: 'v_3',
    venueName: 'Sir CV Raman Executive Seminar Hall',
    description: 'Distinguished lecture by Dr. Sarah Lin (Visiting Scientist, MIT Quantum Lab) delving into optical qubits, cryogenic interconnects, and commercial timelines for quantum superiority.',
    equipment: ['Dolby 5.1 Audio', '4K Laser Projector', 'Interactive Whiteboard', 'Lapel Mic'],
    facultyCoordinator: 'Prof. Ananya Sen',
    facultyEmail: 'ananya.sen@cse.campusflow.edu',
    organizer: 'IEEE Student Branch',
    status: 'approved',
    allowCancellation: true,
    bannerUrl: 'https://images.unsplash.com/photo-1635070041078-e363dbe005cb?w=800&auto=format&fit=crop&q=80',
    budget: 1200,
    createdAt: futureDate(-8),
    tags: ['Quantum', 'Physics', 'Guest Lecture', 'Research']
  },
  {
    id: 'evt_4',
    title: 'Inter-Departmental Basketball Championship 2026',
    department: 'Physical Education & Athletics',
    category: 'Sports',
    date: futureDate(12),
    startTime: '15:00',
    endTime: '19:30',
    expectedAttendance: 600,
    maxCapacity: 1200,
    registeredCount: 380,
    venueId: 'v_4',
    venueName: 'Olympic Indoor Sports Complex',
    description: 'Final tournament playoffs between Engineering, Management, and Design faculties. Includes 3-point contest and halftime student cheer performance.',
    equipment: ['Maple Wood Court', 'Electronic Scoreboard', 'PA Announcement System', 'Paramedic Team'],
    facultyCoordinator: 'Coach Vikram Rathore',
    facultyEmail: 'vikram.rathore@sports.campusflow.edu',
    organizer: 'Campus Sports Council',
    status: 'pending',
    bannerUrl: 'https://images.unsplash.com/photo-1546519638-68e109498ffc?w=800&auto=format&fit=crop&q=80',
    budget: 2100,
    createdAt: futureDate(-4),
    tags: ['Sports', 'Basketball', 'Championship']
  },
  {
    id: 'evt_5',
    title: 'Autonomous Drone Swarm Navigation Workshop',
    department: 'Mechanical & Mechatronics',
    category: 'Workshop',
    date: futureDate(15),
    startTime: '10:00',
    endTime: '16:00',
    expectedAttendance: 110,
    maxCapacity: 120,
    registeredCount: 88,
    venueId: 'v_6',
    venueName: 'Mech Innovation & Robotics Studio',
    description: 'Hands-on hardware lab for building PX4 drone firmware, optical flow positioning, and LiDAR obstacle avoidance algorithms.',
    equipment: ['3D Printers', 'Soldering Stations', 'Safety Enclosures', 'High Current Batteries'],
    facultyCoordinator: 'Prof. K. Venkatesh',
    facultyEmail: 'k.venkatesh@mech.campusflow.edu',
    organizer: 'Robotics Club (RoboTech)',
    status: 'in_review',
    bannerUrl: 'https://images.unsplash.com/photo-1508614589041-895b88991e3e?w=800&auto=format&fit=crop&q=80',
    budget: 1800,
    createdAt: futureDate(-3),
    tags: ['Robotics', 'Hardware', 'Drones', 'Hands-on']
  },
  {
    id: 'evt_6',
    title: 'Annual Alumni Entrepreneurship & Venture Summit',
    department: 'School of Management & E-Cell',
    category: 'Conference',
    date: futureDate(18),
    startTime: '09:30',
    endTime: '17:00',
    expectedAttendance: 750,
    maxCapacity: 850,
    registeredCount: 620,
    venueId: 'v_1',
    venueName: 'Dr. APJ Abdul Kalam Grand Auditorium',
    description: 'Connecting student startup founders with 20+ venture capital funds, angel syndicates, and prominent college unicorn alumni for live elevator pitches.',
    equipment: ['Stage Lighting', 'Dual Projectors', 'Wireless Mics', 'Live Streaming Rig', 'Catering Tables'],
    facultyCoordinator: 'Dr. Rajesh Sharma',
    facultyEmail: 'dean.academics@campusflow.edu',
    organizer: 'Campus Incubation Center (C-Incubate)',
    status: 'approved',
    allowCancellation: true,
    bannerUrl: 'https://images.unsplash.com/photo-1559136555-9303baea8ebd?w=800&auto=format&fit=crop&q=80',
    budget: 6200,
    createdAt: futureDate(-12),
    tags: ['Startups', 'Venture Capital', 'Networking', 'Alumni']
  },
  {
    id: 'evt_7',
    title: 'International Web3 & Zero-Knowledge Summit',
    department: 'Computer Science & Engineering',
    category: 'Conference',
    date: futureDate(21),
    startTime: '10:00',
    endTime: '18:00',
    expectedAttendance: 450,
    maxCapacity: 850,
    registeredCount: 0,
    venueId: 'v_1',
    venueName: 'Dr. APJ Abdul Kalam Grand Auditorium',
    description: 'Technical symposium exploring ZK-SNARKs, consensus protocols, privacy-preserving rollups, and smart contract verification tools.',
    equipment: ['Dual Projectors', 'Acoustic Sound System', 'Simultaneous Translation Booth'],
    facultyCoordinator: 'Prof. Ananya Sen',
    facultyEmail: 'ananya.sen@cse.campusflow.edu',
    organizer: 'Blockchain & Cryptography Lab',
    status: 'rejected',
    rejectionReason: 'Conflict with University Convocation rehearsals scheduled in Main Auditorium.',
    bannerUrl: 'https://images.unsplash.com/photo-1639762681485-074b7f938ba0?w=800&auto=format&fit=crop&q=80',
    budget: 4500,
    createdAt: futureDate(-9),
    tags: ['Cryptography', 'Blockchain', 'Research']
  }
];

export const INITIAL_REGISTRATIONS: Registration[] = [
  {
    id: 'reg_101',
    eventId: 'evt_1',
    eventTitle: 'HackCampus 2026: 36-Hour National AI Hackathon',
    eventDate: futureDate(5),
    venueName: 'Alan Turing Computing Innovation Hall',
    studentName: 'Aarav Patel',
    studentId: '2024-AIDS-042',
    studentUid: 'user_student',
    studentEmail: 'aarav.patel@student.campusflow.edu',
    department: 'Artificial Intelligence & Data Science',
    registeredAt: `${futureDate(-3)} 14:22`,
    qrCodeValue: 'CAMPUSFLOW-EVT1-2024AIDS042-VERIFIED',
    checkedIn: true,
    checkedInAt: `${futureDate(-1)} 08:45`
  },
  {
    id: 'reg_102',
    eventId: 'evt_1',
    eventTitle: 'HackCampus 2026: 36-Hour National AI Hackathon',
    eventDate: futureDate(5),
    venueName: 'Alan Turing Computing Innovation Hall',
    studentName: 'Priya Nambiar',
    studentId: '2024-CSE-118',
    studentUid: 'user_priya',
    studentEmail: 'priya.nambiar@student.campusflow.edu',
    department: 'Computer Science & Engineering',
    registeredAt: `${futureDate(-3)} 15:10`,
    qrCodeValue: 'CAMPUSFLOW-EVT1-2024CSE118-VERIFIED',
    checkedIn: true,
    checkedInAt: `${futureDate(-1)} 09:12`
  },
  {
    id: 'reg_103',
    eventId: 'evt_1',
    eventTitle: 'HackCampus 2026: 36-Hour National AI Hackathon',
    eventDate: futureDate(5),
    venueName: 'Alan Turing Computing Innovation Hall',
    studentName: 'Rohan Deshmukh',
    studentId: '2023-ECE-091',
    studentUid: 'user_rohan',
    studentEmail: 'rohan.d@student.campusflow.edu',
    department: 'Electronics & Communication',
    registeredAt: `${futureDate(-2)} 09:30`,
    qrCodeValue: 'CAMPUSFLOW-EVT1-2023ECE091-VERIFIED',
    checkedIn: false
  },
  {
    id: 'reg_104',
    eventId: 'evt_3',
    eventTitle: 'Frontiers of Quantum Computing & Photonic Circuits',
    eventDate: futureDate(7),
    venueName: 'Sir CV Raman Executive Seminar Hall',
    studentName: 'Aarav Patel',
    studentId: '2024-AIDS-042',
    studentUid: 'user_student',
    studentEmail: 'aarav.patel@student.campusflow.edu',
    department: 'Artificial Intelligence & Data Science',
    registeredAt: `${futureDate(-2)} 11:45`,
    qrCodeValue: 'CAMPUSFLOW-EVT3-2024AIDS042-VERIFIED',
    checkedIn: false
  },
  {
    id: 'reg_105',
    eventId: 'evt_6',
    eventTitle: 'Annual Alumni Entrepreneurship & Venture Summit',
    eventDate: futureDate(18),
    venueName: 'Dr. APJ Abdul Kalam Grand Auditorium',
    studentName: 'Aarav Patel',
    studentId: '2024-AIDS-042',
    studentUid: 'user_student',
    studentEmail: 'aarav.patel@student.campusflow.edu',
    department: 'Artificial Intelligence & Data Science',
    registeredAt: `${futureDate(-1)} 16:20`,
    qrCodeValue: 'CAMPUSFLOW-EVT6-2024AIDS042-VERIFIED',
    checkedIn: false
  },
  {
    id: 'reg_106',
    eventId: 'evt_3',
    eventTitle: 'Frontiers of Quantum Computing & Photonic Circuits',
    eventDate: futureDate(7),
    venueName: 'Sir CV Raman Executive Seminar Hall',
    studentName: 'Neha Kapoor',
    studentId: '2025-MECH-022',
    studentEmail: 'neha.k@student.campusflow.edu',
    department: 'Mechanical Engineering',
    registeredAt: `${futureDate(-2)} 10:15`,
    qrCodeValue: 'CAMPUSFLOW-EVT3-2025MECH022-VERIFIED',
    checkedIn: true,
    checkedInAt: `${futureDate(-1)} 10:50`
  }
];

export const INITIAL_NOTIFICATIONS: AppNotification[] = [
  {
    id: 'notif_1',
    title: 'New Event Approval Request',
    message: 'Prof. Ananya Sen submitted "Spandan 2026 Cultural Gala" for administrative review.',
    timestamp: '15 mins ago',
    type: 'approval',
    read: false,
    eventId: 'evt_2'
  },
  {
    id: 'notif_2',
    title: 'Venue Conflict Detected',
    message: 'Robotics Workshop has requested Mech Studio while HVAC scheduled maintenance is in progress.',
    timestamp: '1 hour ago',
    type: 'conflict',
    read: false,
    eventId: 'evt_5'
  },
  {
    id: 'notif_3',
    title: 'HackCampus Registration Surge',
    message: 'HackCampus 2026 has reached 90% capacity (218 / 240 seats allocated).',
    timestamp: '3 hours ago',
    type: 'info',
    read: true,
    eventId: 'evt_1'
  },
  {
    id: 'notif_4',
    title: 'Digital Pass Issued',
    message: 'Your registration for Frontiers of Quantum Computing has been confirmed. Pass ready.',
    timestamp: 'Yesterday',
    type: 'info',
    read: true,
    eventId: 'evt_3'
  },
  {
    id: 'notif_5',
    title: 'Equipment Requisition Alert',
    message: `Dual 4K laser projector booked for Turing Hall on ${futureDate(5)}.`,
    timestamp: '2 days ago',
    type: 'alert',
    read: true
  }
];

export const DEPARTMENTS = [
  'Computer Science & Engineering',
  'Artificial Intelligence & Data Science',
  'Electronics & Communication',
  'Mechanical & Mechatronics',
  'Civil & Environmental Engineering',
  'School of Management & E-Cell',
  'Student Affairs & Cultural Committee',
  'Physical Education & Athletics'
];

export const EVENT_CATEGORIES = [
  'Technical',
  'Cultural',
  'Sports',
  'Workshop',
  'Conference',
  'Hackathon',
  'Guest Lecture',
  'Webinar'
];

export const EQUIPMENT_OPTIONS = [
  'Acoustic PA Sound System',
  'Dual 4K Projectors',
  'Stage Spotlights & DMX Lighting',
  'High-Speed Dedicated Gigabit LAN',
  'Wireless Lapel & Handheld Microphones',
  'Live Streaming & Recording Rig',
  'Central Air Conditioning',
  'Podium & Smart Whiteboard',
  'Heavy Duty Extension Power Strips',
  'VIP Hospitality & Greenroom Kit'
];
