import { X } from "lucide-react";
import { useEffect } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  LabelList,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

const BMI_ZONES = [
  { label: "Thiếu cân", range: "< 18,5", color: "#38bdf8", widthPct: 20.45 },
  { label: "Bình thường", range: "18,5 – 24,9", color: "#10b981", widthPct: 29.55 },
  { label: "Thừa cân", range: "25,0 – 29,9", color: "#f59e0b", widthPct: 22.73 },
  { label: "Béo phì", range: "≥ 30,0", color: "#ef4444", widthPct: 27.27 },
];

const MACRO_COLORS = {
  protein: "#059669",
  carb: "#2563eb",
  fat: "#f59e0b",
};

const GOAL_INFO = {
  fat_loss: { label: "Giảm mỡ" },
  muscle_gain: { label: "Tăng cơ" },
  maintain: { label: "Duy trì vóc dáng" },
};

function formatNumber(val) {
  if (val == null || Number.isNaN(Number(val))) return "-";
  return Number(val).toLocaleString("vi-VN", { maximumFractionDigits: 1 });
}

function BmiGaugeVisual({ bmi, heightCm }) {
  // Scale [14, 36] -> 0%..100% matching BMI_ZONES widths: 4.5/22, 6.5/22, 5/22, 6/22
  const clamped = bmi != null ? Math.min(36, Math.max(14, Number(bmi))) : null;
  const markerPct = clamped != null ? ((clamped - 14) / 22) * 100 : null;
  const heightM = heightCm ? Number(heightCm) / 100 : null;
  const minHealthy = heightM ? Math.round(18.5 * heightM * heightM * 10) / 10 : null;
  const maxHealthy = heightM ? Math.round(24.9 * heightM * heightM * 10) / 10 : null;

  return (
    <div className="metric-visual-box">
      <div className="metric-visual-title">Thang phân loại BMI (WHO)</div>
      <div className="bmi-gauge-wrap">
        {markerPct != null && (
          <div className="bmi-gauge-marker-row">
            <div className="bmi-gauge-marker" style={{ left: `${markerPct}%` }}>
              <span className="bmi-gauge-marker-pill">
                Bạn: {formatNumber(bmi)}
              </span>
              <span className="bmi-gauge-marker-arrow" />
            </div>
          </div>
        )}
        <div className="bmi-gauge-bar">
          {BMI_ZONES.map((z) => (
            <div
              key={z.label}
              className="bmi-gauge-seg"
              style={{ width: `${z.widthPct}%`, backgroundColor: z.color }}
              title={`${z.label} (${z.range})`}
            />
          ))}
        </div>
        <div className="bmi-gauge-ticks">
          <span style={{ left: "20.45%" }}>18,5</span>
          <span style={{ left: "50%" }}>25,0</span>
          <span style={{ left: "72.73%" }}>30,0</span>
        </div>
        <div className="bmi-gauge-legend">
          {BMI_ZONES.map((z) => (
            <div key={z.label} className="bmi-gauge-legend-item">
              <span
                className="metric-legend-dot"
                style={{ backgroundColor: z.color }}
              />
              <span>
                {z.label} ({z.range})
              </span>
            </div>
          ))}
        </div>
      </div>
      {minHealthy != null && maxHealthy != null && (
        <div className="metric-visual-footnote">
          <span>
            Khoảng cân nặng khỏe mạnh (BMI 18,5–24,9):{" "}
            <strong>
              {formatNumber(minHealthy)} – {formatNumber(maxHealthy)} kg
            </strong>
          </span>
        </div>
      )}
    </div>
  );
}

function IbwComparisonChart({ weightKg, ibwKg }) {
  if (weightKg == null && ibwKg == null) {
    return (
      <div className="metric-visual-box metric-visual-empty">
        Chưa đủ dữ liệu cân nặng và chiều cao để vẽ biểu đồ so sánh.
      </div>
    );
  }

  const data = [
    { name: "Hiện tại", value: Number(weightKg || 0), fill: "#2563eb" },
    { name: "Lý tưởng (IBW)", value: Number(ibwKg || 0), fill: "#059669" },
  ];

  const diff =
    weightKg != null && ibwKg != null
      ? Math.round((Number(weightKg) - Number(ibwKg)) * 10) / 10
      : null;

  return (
    <div className="metric-visual-box">
      <div className="metric-visual-title">So sánh cân nặng hiện tại &amp; IBW</div>
      <div className="metric-chart-area">
        <ResponsiveContainer width="100%" height={150}>
          <BarChart
            data={data}
            layout="vertical"
            margin={{ top: 6, right: 68, left: 10, bottom: 4 }}
          >
            <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" horizontal={false} />
            <XAxis
              type="number"
              tick={{ fontSize: 12, fill: "#64748b" }}
              unit=" kg"
              domain={[0, "dataMax + 15"]}
            />
            <YAxis
              type="category"
              dataKey="name"
              width={108}
              tick={{ fontSize: 12.5, fontWeight: 600, fill: "#334155" }}
            />
            <Tooltip
              formatter={(value) => [`${formatNumber(value)} kg`, "Cân nặng"]}
              contentStyle={{
                borderRadius: "10px",
                border: "1px solid #e2e8f0",
                fontSize: "13px",
              }}
            />
            <Bar dataKey="value" radius={[0, 6, 6, 0]} barSize={26}>
              {data.map((entry) => (
                <Cell key={entry.name} fill={entry.fill} />
              ))}
              <LabelList
                dataKey="value"
                position="right"
                offset={8}
                formatter={(v) => `${formatNumber(v)} kg`}
                style={{ fontSize: 12.5, fontWeight: 700, fill: "#0f172a" }}
              />
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
      {diff != null && (
        <div className="metric-visual-footnote">
          <span>
            Chênh lệch so với IBW:{" "}
            <strong>
              {diff > 0 ? `+${formatNumber(diff)}` : formatNumber(diff)} kg
            </strong>
          </span>
        </div>
      )}
    </div>
  );
}

function EnergyComparisonChart({ title, bars }) {
  const hasAny = bars.some((b) => b.value > 0);
  if (!hasAny) {
    return (
      <div className="metric-visual-box metric-visual-empty">
        Chưa có đủ dữ liệu năng lượng để hiển thị biểu đồ.
      </div>
    );
  }

  return (
    <div className="metric-visual-box">
      <div className="metric-visual-title">{title}</div>
      <div className="metric-chart-area">
        <ResponsiveContainer width="100%" height={205}>
          <BarChart data={bars} margin={{ top: 22, right: 16, left: 0, bottom: 4 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
            <XAxis
              dataKey="name"
              tick={{ fontSize: 12.5, fontWeight: 600, fill: "#334155" }}
            />
            <YAxis
              tick={{ fontSize: 12, fill: "#64748b" }}
              unit=" kcal"
              width={74}
            />
            <Tooltip
              formatter={(value) => [`${formatNumber(value)} kcal`, "Năng lượng"]}
              contentStyle={{
                borderRadius: "10px",
                border: "1px solid #e2e8f0",
                fontSize: "13px",
              }}
            />
            <Bar dataKey="value" radius={[6, 6, 0, 0]} barSize={44}>
              {bars.map((entry) => (
                <Cell key={entry.name} fill={entry.color} />
              ))}
              <LabelList
                dataKey="value"
                position="top"
                offset={6}
                formatter={(v) => formatNumber(v)}
                style={{ fontSize: 12, fontWeight: 700, fill: "#0f172a" }}
              />
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

function MacroBreakdownChart({ proteinG, carbG, fatG }) {
  const p = Number(proteinG || 0);
  const c = Number(carbG || 0);
  const f = Number(fatG || 0);

  const pKcal = p * 4;
  const cKcal = c * 4;
  const fKcal = f * 9;
  const totalKcal = pKcal + cKcal + fKcal;

  if (totalKcal <= 0) {
    return (
      <div className="metric-visual-box metric-visual-empty">
        Chưa có dữ liệu phân bổ Macro để vẽ biểu đồ.
      </div>
    );
  }

  const pPct = Math.round((pKcal / totalKcal) * 100);
  const cPct = Math.round((cKcal / totalKcal) * 100);
  const fPct = 100 - pPct - cPct;

  const data = [
    {
      name: "Protein (Đạm)",
      grams: p,
      kcal: pKcal,
      pct: pPct,
      perGram: "4 kcal/g",
      color: MACRO_COLORS.protein,
    },
    {
      name: "Carbohydrate (Tinh bột)",
      grams: c,
      kcal: cKcal,
      pct: cPct,
      perGram: "4 kcal/g",
      color: MACRO_COLORS.carb,
    },
    {
      name: "Fat (Chất béo)",
      grams: f,
      kcal: fKcal,
      pct: fPct,
      perGram: "9 kcal/g",
      color: MACRO_COLORS.fat,
    },
  ];

  return (
    <div className="metric-visual-box">
      <div className="metric-visual-title">Tỷ lệ năng lượng từ 3 nhóm Macro</div>
      <div className="metric-pie-layout">
        <div className="metric-pie-wrap">
          <ResponsiveContainer width="100%" height={200}>
            <PieChart>
              <Pie
                data={data}
                dataKey="kcal"
                nameKey="name"
                innerRadius={54}
                outerRadius={82}
                paddingAngle={3}
              >
                {data.map((entry) => (
                  <Cell key={entry.name} fill={entry.color} />
                ))}
              </Pie>
              <Tooltip
                formatter={(value, _name, item) => [
                  `${formatNumber(value)} kcal (${item?.payload?.grams ?? 0} g · ${item?.payload?.pct ?? 0}%)`,
                  item?.payload?.name || "Macro",
                ]}
                contentStyle={{
                  borderRadius: "10px",
                  border: "1px solid #e2e8f0",
                  fontSize: "13px",
                }}
              />
            </PieChart>
          </ResponsiveContainer>
          <div className="metric-pie-center">
            <div className="metric-pie-center-val">{formatNumber(totalKcal)}</div>
            <div className="metric-pie-center-sub">kcal</div>
          </div>
        </div>
        <div className="metric-pie-legend">
          {data.map((item) => (
            <div key={item.name} className="metric-pie-legend-row">
              <div className="metric-pie-legend-left">
                <span
                  className="metric-legend-dot"
                  style={{ backgroundColor: item.color }}
                />
                <div>
                  <div className="metric-macro-name">{item.name}</div>
                  <div className="metric-macro-sub">
                    {item.perGram} · {formatNumber(item.kcal)} kcal
                  </div>
                </div>
              </div>
              <div className="metric-pie-legend-right">
                <strong>{formatNumber(item.grams)} g</strong>
                <span>({item.pct}%)</span>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function buildMetricContent(metricKey, user) {
  const bio = user?.biometrics || {};
  const targets = user?.plan_targets || {};
  const macros = targets?.macro_split || {};

  const gender = bio.gender === "female" ? "female" : "male";
  const hardFloor = gender === "female" ? 1200 : 1500;
  const goal = GOAL_INFO[targets.fitness_goal] || GOAL_INFO.maintain;

  function buildEnergyBars(highlightKey) {
    return [
      {
        name: "BMR",
        value: Number(targets.bmr_kcal || 0),
        color: highlightKey === "bmr" ? "#059669" : "#cbd5e1",
      },
      {
        name: "TDEE",
        value: Number(targets.tdee_kcal || 0),
        color: highlightKey === "tdee" ? "#059669" : "#cbd5e1",
      },
      {
        name: "Calo mục tiêu",
        value: Number(targets.target_calorie_kcal || 0),
        color: highlightKey === "target_calories" ? "#059669" : "#cbd5e1",
      },
    ];
  }

  switch (metricKey) {
    case "bmi":
      return {
        title: "Chỉ số khối cơ thể (BMI)",
        subtitle: "Body Mass Index — Đánh giá tương quan cân nặng và chiều cao",
        visual: <BmiGaugeVisual bmi={bio.bmi} heightCm={bio.height_cm} />,
        meaning:
          "BMI là thước đo sàng lọc phổ biến giúp nhận biết tình trạng cân nặng của cơ thể đang ở mức thiếu cân, bình thường, thừa cân hay béo phì dựa trên chiều cao hiện tại.",
        notes: [
          "Ngưỡng cân nặng khỏe mạnh theo WHO nằm trong khoảng 18,5 – 24,9.",
          "BMI không phân biệt trực tiếp khối cơ và khối mỡ; người tập tạ nhiều cơ bắp có thể có BMI hơi cao dù tỷ lệ mỡ thấp.",
        ],
      };

    case "ibw":
      return {
        title: "Cân nặng lý tưởng (IBW)",
        subtitle: "Ideal Body Weight — Mức cân nặng tham chiếu theo chiều cao",
        visual: (
          <IbwComparisonChart weightKg={bio.weight_kg} ibwKg={bio.ibw_kg} />
        ),
        meaning:
          "IBW là mức cân nặng lý tưởng ước tính theo chiều cao và giới tính sinh học bằng công thức Devine, đóng vai trò mốc tham khảo để đặt mục tiêu tăng hoặc giảm cân thực tế.",
        notes: [
          "IBW chỉ là điểm tham chiếu trung bình; thể trạng săn chắc có nhiều cơ bắp hoàn toàn có thể nặng hơn IBW một chút mà vẫn khỏe mạnh.",
          "Nên kết hợp theo dõi tiến độ cân nặng theo thời gian và số đo các vòng cơ thể.",
        ],
      };

    case "bmr":
      return {
        title: "Tỷ lệ trao đổi chất cơ bản (BMR)",
        subtitle: "Basal Metabolic Rate — Năng lượng tối thiểu duy trì sự sống",
        visual: (
          <EnergyComparisonChart
            title="So sánh BMR, TDEE và Calo mục tiêu"
            bars={buildEnergyBars("bmr")}
          />
        ),
        meaning:
          "BMR là lượng calo cơ thể tự tiêu hao mỗi ngày ngay cả khi nằm nghỉ hoàn toàn để duy trì các chức năng sống như hô hấp, tuần hoàn, duy trì thân nhiệt và hoạt động của các cơ quan.",
        notes: [
          "BMR thường chiếm khoảng 60% – 70% tổng năng lượng tiêu hao hằng ngày.",
          `Nguyên tắc an toàn y khoa: Không nên nạp dưới BMR và không thấp hơn mức sàn ${formatNumber(hardFloor)} kcal/ngày.`,
        ],
      };

    case "tdee":
      return {
        title: "Tổng năng lượng tiêu hao (TDEE)",
        subtitle: "Total Daily Energy Expenditure — Calo giữ cân mỗi ngày",
        visual: (
          <EnergyComparisonChart
            title="So sánh BMR, TDEE và Calo mục tiêu"
            bars={buildEnergyBars("tdee")}
          />
        ),
        meaning:
          "TDEE là tổng lượng calo thực tế cơ thể đốt cháy trong 24 giờ, bao gồm năng lượng nền (BMR) cộng với toàn bộ vận động sinh hoạt và các buổi tập luyện thể thao.",
        notes: [
          "Ăn bằng TDEE sẽ giúp giữ nguyên cân nặng hiện tại.",
          "Muốn giảm mỡ cần nạp thấp hơn TDEE (thâm hụt); muốn tăng cơ cần nạp cao hơn TDEE (thặng dư) kết hợp tập kháng lực.",
        ],
      };

    case "target_calories":
      return {
        title: "Calo mục tiêu / ngày",
        subtitle: `Mức năng lượng nạp khuyến nghị cho mục tiêu ${goal.label}`,
        visual: (
          <EnergyComparisonChart
            title="So sánh BMR, TDEE và Calo mục tiêu"
            bars={buildEnergyBars("target_calories")}
          />
        ),
        meaning:
          "Calo mục tiêu là lượng năng lượng bạn nên nạp vào qua thực phẩm mỗi ngày để đạt tốc độ thay đổi vóc dáng bền vững mà vẫn bảo vệ cơ bắp và sức khỏe chuyển hóa.",
        notes: [
          `Hệ thống luôn kẹp ngưỡng dưới tại max(BMR, ${formatNumber(hardFloor)} kcal) để tránh suy nhược hoặc mất cơ khi giảm mỡ.`,
        ],
      };

    case "macro":
      return {
        title: "Phân bổ Macro hằng ngày",
        subtitle: `Protein · Carbohydrate · Fat theo mục tiêu ${goal.label}`,
        visual: (
          <MacroBreakdownChart
            proteinG={macros.protein_g}
            carbG={macros.carb_g}
            fatG={macros.fat_g}
          />
        ),
        meaning:
          "Macro (chất dinh dưỡng đa lượng) gồm Protein, Carbohydrate và Fat — 3 nguồn cung cấp toàn bộ năng lượng cho cơ thể, quyết định trực tiếp chất lượng phục hồi cơ bắp, hiệu suất tập và tỷ lệ mỡ/cơ.",
        notes: [
          "Protein (Đạm): Xây dựng và sửa chữa mô cơ sau tập luyện, giúp no lâu khi ăn kiêng.",
          "Carbohydrate (Tinh bột): Nguồn nhiên liệu chính cho não bộ và các buổi tập tạ cường độ cao.",
          "Fat (Chất béo): Hỗ trợ cân bằng hormone, hấp thu vitamin tan trong dầu (A, D, E, K) và bảo vệ khớp.",
        ],
      };

    default:
      return null;
  }
}

export default function MetricExplainModal({ metricKey, user, onClose }) {
  useEffect(() => {
    if (!metricKey) return undefined;

    function handleKeyDown(e) {
      if (e.key === "Escape") {
        onClose();
      }
    }

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", handleKeyDown);

    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [metricKey, onClose]);

  if (!metricKey) return null;

  const content = buildMetricContent(metricKey, user);
  if (!content) return null;

  return (
    <div
      className="exercises-modal-backdrop"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="metric-modal-title"
    >
      <div
        className="card metric-explain-modal"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="metric-modal-header">
          <div>
            <h2 id="metric-modal-title" className="metric-modal-title">
              {content.title}
            </h2>
            <p className="metric-modal-subtitle">{content.subtitle}</p>
          </div>
          <button
            type="button"
            className="metric-modal-close"
            onClick={onClose}
            aria-label="Đóng giải thích chỉ số"
          >
            <X size={18} />
          </button>
        </div>

        {content.visual}

        <div className="metric-modal-section">
          <h3 className="metric-modal-section-title">Ý nghĩa</h3>
          <p className="metric-modal-text">{content.meaning}</p>
        </div>

        <div className="metric-modal-section">
          <h3 className="metric-modal-section-title">Lưu ý</h3>
          <ul className="metric-modal-notes">
            {content.notes.map((note) => (
              <li key={note}>{note}</li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}
