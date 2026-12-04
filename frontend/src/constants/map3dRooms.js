export const MAP3D_OVERVIEW_CAMERA = {
  position: [20, 25, 24],
  target: [0, 0.5, -0.5],
};

export const MAP3D_ROOMS = [
  {
    id: "reception",
    code: "01",
    pageLabel: "Tổng quan",
    subtitle: "Trung tâm điều phối mục tiêu, năng lượng & lịch trình hôm nay",
    path: "/dashboard",
    accentColor: "#1D4ED8",
    accentSoft: "#DBEAFE",
    textOnAccent: "#FFFFFF",
    wallColor: "#DBEAFE",
    rects: [{ x1: 2, z1: 7, x2: 11, z2: 14 }],
    interiorCamPos: [6.5, 1.85, 11.2],
    interiorStartAngle: -Math.PI * 0.55,
    bubbleAnchor: [6.5, 3.1, 10.5],
  },
  {
    id: "gym",
    code: "02",
    pageLabel: "Lịch tập",
    subtitle: "Kế hoạch buổi tập, mức tạ, số hiệp & check-in luyện tập",
    path: "/workout",
    accentColor: "#D92B2B",
    accentSoft: "#FEE2E2",
    textOnAccent: "#FFFFFF",
    wallColor: "#E8EAEE",
    rects: [
      { x1: 3, z1: -10, x2: 11, z2: 7 },
      { x1: -11, z1: -4, x2: 3, z2: 1 },
      { x1: -2, z1: 1, x2: 3, z2: 7 },
    ],
    interiorCamPos: [6.4, 1.95, -1.5],
    interiorStartAngle: -Math.PI * 0.45,
    bubbleAnchor: [4.5, 3.6, -2.0],
  },
  {
    id: "library",
    code: "03",
    pageLabel: "Kho bài tập",
    subtitle: "Tra cứu kỹ thuật động tác, nhóm cơ & video hướng dẫn",
    path: "/exercises",
    accentColor: "#F5C400",
    accentSoft: "#FEF3C7",
    textOnAccent: "#111111",
    wallColor: "#FEF3C7",
    rects: [{ x1: -3, z1: -15, x2: 11, z2: -10 }],
    interiorCamPos: [4.0, 1.85, -12.3],
    interiorStartAngle: -Math.PI * 0.5,
    bubbleAnchor: [4.0, 3.2, -12.5],
  },
  {
    id: "kitchen",
    code: "04",
    pageLabel: "Dinh dưỡng",
    subtitle: "Thực đơn cá nhân hóa, macro protein/carb/fat & đổi món",
    path: "/nutrition",
    accentColor: "#15803D",
    accentSoft: "#DCFCE7",
    textOnAccent: "#FFFFFF",
    wallColor: "#DCFCE7",
    rects: [{ x1: -11, z1: -10, x2: 3, z2: -4 }],
    interiorCamPos: [-4.2, 1.85, -6.2],
    interiorStartAngle: -Math.PI * 0.5,
    bubbleAnchor: [-4.2, 3.2, -7.0],
  },
  {
    id: "bathroom",
    code: "05",
    pageLabel: "Tiến độ",
    subtitle: "Theo dõi cân nặng, sức mạnh, phục hồi & biểu đồ tăng trưởng",
    path: "/progress",
    accentColor: "#0284C7",
    accentSoft: "#E0F2FE",
    textOnAccent: "#FFFFFF",
    wallColor: "#E0F2FE",
    rects: [{ x1: -11, z1: 1, x2: -2, z2: 7 }],
    interiorCamPos: [-6.0, 1.85, 4.0],
    interiorStartAngle: -Math.PI * 0.35,
    bubbleAnchor: [-6.5, 3.1, 4.0],
  },
  {
    id: "locker",
    code: "06",
    pageLabel: "Hồ sơ",
    subtitle: "Chỉ số cơ thể, khảo sát mục tiêu & thiết lập cá nhân",
    path: "/profile",
    accentColor: "#EA580C",
    accentSoft: "#FFEDD5",
    textOnAccent: "#FFFFFF",
    wallColor: "#FFEDD5",
    rects: [{ x1: -11, z1: 7, x2: 2, z2: 14 }],
    interiorCamPos: [-3.2, 1.85, 10.6],
    interiorStartAngle: -Math.PI * 0.6,
    bubbleAnchor: [-4.5, 3.1, 10.5],
  },
];

export function getRoomByPath(pathname) {
  if (!pathname) return MAP3D_ROOMS[0];
  if (pathname.startsWith("/progress")) {
    return MAP3D_ROOMS.find((room) => room.id === "bathroom") || MAP3D_ROOMS[0];
  }
  const exact = MAP3D_ROOMS.find(
    (room) => pathname === room.path || pathname.startsWith(`${room.path}/`)
  );
  return exact || MAP3D_ROOMS[0];
}

export function getRoomById(roomId) {
  return MAP3D_ROOMS.find((room) => room.id === roomId) || MAP3D_ROOMS[0];
}
