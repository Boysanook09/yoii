import React, { useMemo, useState } from "react";
import { DndContext, closestCenter, PointerSensor, useSensor, useSensors } from "@dnd-kit/core";
import { arrayMove, SortableContext, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { motion } from "framer-motion";
import { v4 as uuidv4 } from "uuid";
import QRCode from "react-qr-code";
import { format } from "date-fns";
import { Plus, Search, FileText, Send, Printer, QrCode, Wrench } from "lucide-react";

// ===== Mock shadcn/ui minimal wrappers (works in this playground without external setup) =====
// NOTE: In a real app, replace these with shadcn/ui components
const Card = ({ className = "", children }) => (
  <div className={`rounded-2xl shadow-sm border bg-white ${className}`}>{children}</div>
);
const CardHeader = ({ className = "", children }) => (
  <div className={`p-4 border-b ${className}`}>{children}</div>
);
const CardContent = ({ className = "", children }) => (
  <div className={`p-4 ${className}`}>{children}</div>
);
const Button = ({ className = "", children, ...props }) => (
  <button
    className={`px-3 py-2 rounded-2xl shadow-sm border hover:shadow transition text-sm ${className}`}
    {...props}
  >
    {children}
  </button>
);
const Input = ({ className = "", ...props }) => (
  <input className={`w-full px-3 py-2 rounded-xl border bg-white outline-none ${className}`} {...props} />
);
const Textarea = ({ className = "", ...props }) => (
  <textarea className={`w-full px-3 py-2 rounded-xl border bg-white outline-none ${className}`} {...props} />
);
const Label = ({ className = "", children }) => (
  <label className={`text-sm text-gray-700 ${className}`}>{children}</label>
);

// ===== Types =====
const STATUSES = [
  { key: "RECEIVED", label: "รับเครื่อง" },
  { key: "DIAGNOSING", label: "ตรวจเช็ค" },
  { key: "QUOTED", label: "เสนอราคา" },
  { key: "WAIT_CONFIRM", label: "รอลูกค้ายืนยัน" },
  { key: "REPAIRING", label: "กำลังซ่อม" },
  { key: "WAIT_PARTS", label: "รออะไหล่" },
  { key: "QC", label: "QC" },
  { key: "WAIT_PAYMENT", label: "รอชำระ" },
  { key: "DONE", label: "ปิดงาน" },
];

function genJobNo() {
  const today = format(new Date(), "yyyyMMdd");
  const rnd = Math.floor(Math.random() * 900 + 100);
  return `R-${today}-${rnd}`;
}

function saveJobs(jobs) {
  localStorage.setItem("repair_jobs", JSON.stringify(jobs));
}
function loadJobs() {
  try {
    const raw = localStorage.getItem("repair_jobs");
    return raw ? JSON.parse(raw) : [];
  } catch (e) {
    return [];
  }
}

// ===== Sortable Card =====
function SortableCard({ id, children }) {
  const { attributes, listeners, setNodeRef, transform, transition } = useSortable({ id });
  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
  };
  return (
    <div ref={setNodeRef} style={style} {...attributes} {...listeners} className="cursor-grab active:cursor-grabbing">
      {children}
    </div>
  );
}

export default function RepairServiceKanban() {
  const [jobs, setJobs] = useState(() => {
    const existing = loadJobs();
    if (existing.length) return existing;
    const seed = [
      {
        id: uuidv4(),
        jobNo: genJobNo(),
        customer: { name: "คุณเอ", phone: "081-234-5678" },
        device: { type: "เครื่องซักผ้า", brand: "Samsung", model: "WA10" },
        issue: "ไม่ปั่น",
        deposit: 500,
        status: "RECEIVED",
        createdAt: new Date().toISOString(),
        dueDate: new Date(Date.now() + 3 * 86400000).toISOString(),
      },
      {
        id: uuidv4(),
        jobNo: genJobNo(),
        customer: { name: "คุณบี", phone: "089-999-1111" },
        device: { type: "ทีวี", brand: "LG", model: "OLED55" },
        issue: "ภาพติดๆ ดับๆ",
        deposit: 0,
        status: "WAIT_PARTS",
        createdAt: new Date().toISOString(),
        dueDate: new Date(Date.now() + 5 * 86400000).toISOString(),
      },
    ];
    saveJobs(seed);
    return seed;
  });

  const [q, setQ] = useState("");
  const [showQRFor, setShowQRFor] = useState(null);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } })
  );

  const filteredJobs = useMemo(() => {
    if (!q) return jobs;
    const k = q.toLowerCase();
    return jobs.filter((j) =>
      [
        j.jobNo,
        j.customer?.name,
        j.customer?.phone,
        j.device?.type,
        j.device?.brand,
        j.device?.model,
        j.issue,
      ]
        .filter(Boolean)
        .some((t) => String(t).toLowerCase().includes(k))
    );
  }, [jobs, q]);

  function createJob(form) {
    const fd = new FormData(form);
    const job = {
      id: uuidv4(),
      jobNo: genJobNo(),
      customer: {
        name: fd.get("customer_name") || "",
        phone: fd.get("customer_phone") || "",
        email: fd.get("customer_email") || "",
      },
      device: {
        type: fd.get("device_type") || "",
        brand: fd.get("device_brand") || "",
        model: fd.get("device_model") || "",
        serial: fd.get("device_serial") || "",
      },
      issue: fd.get("issue") || "",
      deposit: Number(fd.get("deposit") || 0),
      status: "RECEIVED",
      createdAt: new Date().toISOString(),
      dueDate: fd.get("due_date") || null,
    };
    const next = [job, ...jobs];
    setJobs(next);
    saveJobs(next);
    setShowQRFor(job);
    form.reset();
  }

  function updateJob(id, patch) {
    const next = jobs.map((j) => (j.id === id ? { ...j, ...patch } : j));
    setJobs(next);
    saveJobs(next);
  }

  function handleDragEnd(event) {
    const { active, over } = event;
    if (!over) return;
    const jobId = active.id;
    const newStatus = over.id;
    updateJob(jobId, { status: newStatus });
  }

  function Column({ statusKey, children }) {
    const label = STATUSES.find((s) => s.key === statusKey)?.label || statusKey;
    const items = filteredJobs.filter((j) => j.status === statusKey);

    return (
      <Card className="min-w-[280px] w-full">
        <CardHeader className="bg-gray-50 flex items-center justify-between">
          <div className="font-medium flex items-center gap-2">
            <Wrench className="w-4 h-4" /> {label}
          </div>
          <div className="text-xs text-gray-500">{items.length} งาน</div>
        </CardHeader>
        <CardContent>
          <SortableContext items={items.map((i) => i.id)} strategy={verticalListSortingStrategy}>
            <div className="flex flex-col gap-3">
              {items.map((j) => (
                <SortableCard key={j.id} id={j.id}>
                  <motion.div layout className="p-3 rounded-xl border hover:shadow-sm">
                    <div className="flex items-center justify-between">
                      <div className="font-semibold">{j.jobNo}</div>
                      <div className="text-xs text-gray-500">ครบกำหนด {j.dueDate ? format(new Date(j.dueDate), "dd/MM") : "-"}</div>
                    </div>
                    <div className="text-sm mt-1">
                      <div className="truncate">{j.customer?.name} • {j.customer?.phone}</div>
                      <div className="text-gray-600 truncate">{j.device?.type} {j.device?.brand} {j.device?.model}</div>
                      <div className="text-gray-500 line-clamp-2">{j.issue}</div>
                    </div>
                    <div className="flex gap-2 mt-2">
                      <Button onClick={() => setShowQRFor(j)} className="text-xs flex items-center gap-1">
                        <QrCode className="w-4 h-4"/> QR
                      </Button>
                      <Button onClick={() => updateJob(j.id, { status: "QUOTED" })} className="text-xs">เสนอราคา</Button>
                      <Button onClick={() => updateJob(j.id, { status: "DONE" })} className="text-xs">ปิดงาน</Button>
                    </div>
                  </motion.div>
                </SortableCard>
              ))}
            </div>
          </SortableContext>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="p-6 bg-gray-100 min-h-screen">
      <div className="max-w-7xl mx-auto">
        <div className="flex flex-col md:flex-row gap-4 items-start mb-4">
          <div className="flex-1">
            <h1 className="text-2xl md:text-3xl font-semibold">ระบบรับงานซ่อม + กระดานงาน (Kanban)</h1>
            <p className="text-gray-600">ต้นแบบ UI สำหรับร้านซ่อมเครื่องใช้ไฟฟ้า</p>
          </div>
          <div className="flex items-center gap-2 w-full md:w-96">
            <div className="relative w-full">
              <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-gray-400"/>
              <Input placeholder="ค้นหาด้วย เลขงาน/ลูกค้า/เบอร์/อุปกรณ์/อาการ" value={q} onChange={(e)=>setQ(e.target.value)} className="pl-9"/>
            </div>
            <Button onClick={()=>{localStorage.removeItem("repair_jobs"); const d=[]; setJobs(d);}}>ล้างข้อมูล</Button>
          </div>
        </div>

        {/* ===== Intake Form & Preview ===== */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 mb-6">
          <Card>
            <CardHeader>
              <div className="flex items-center justify-between">
                <div className="font-medium flex items-center gap-2"><Plus className="w-4 h-4"/> รับงานซ่อมใหม่</div>
                <div className="text-xs text-gray-500">เลขงานจะถูกสร้างอัตโนมัติ</div>
              </div>
            </CardHeader>
            <CardContent>
              <form
                onSubmit={(e)=>{e.preventDefault(); createJob(e.currentTarget);}}
                className="grid grid-cols-2 gap-3"
              >
                <div className="col-span-2 font-semibold">ข้อมูลลูกค้า</div>
                <div>
                  <Label>ชื่อลูกค้า</Label>
                  <Input name="customer_name" required />
                </div>
                <div>
                  <Label>เบอร์โทร</Label>
                  <Input name="customer_phone" required />
                </div>
                <div className="col-span-2">
                  <Label>อีเมล (ถ้ามี)</Label>
                  <Input name="customer_email" type="email" />
                </div>

                <div className="col-span-2 font-semibold mt-2">ข้อมูลอุปกรณ์</div>
                <div>
                  <Label>ประเภทเครื่อง</Label>
                  <Input name="device_type" placeholder="เช่น เครื่องซักผ้า/ทีวี/ตู้เย็น" required />
                </div>
                <div>
                  <Label>ยี่ห้อ</Label>
                  <Input name="device_brand" />
                </div>
                <div>
                  <Label>รุ่น</Label>
                  <Input name="device_model" />
                </div>
                <div>
                  <Label>Serial</Label>
                  <Input name="device_serial" />
                </div>

                <div className="col-span-2">
                  <Label>อาการเสีย</Label>
                  <Textarea name="issue" rows={3} placeholder="ระบุอาการโดยย่อ" />
                </div>

                <div>
                  <Label>มัดจำ (บาท)</Label>
                  <Input name="deposit" type="number" min={0} defaultValue={0} />
                </div>
                <div>
                  <Label>กำหนดเสร็จ (Due Date)</Label>
                  <Input name="due_date" type="date" />
                </div>

                <div className="col-span-2 flex gap-2 pt-2">
                  <Button type="submit" className="bg-black text-white hover:opacity-90 flex items-center gap-2"><Plus className="w-4 h-4"/> บันทึกงาน</Button>
                  <Button type="button" onClick={()=>setShowQRFor({ jobNo: genJobNo() })} className="flex items-center gap-2"><QrCode className="w-4 h-4"/> ตัวอย่าง QR</Button>
                  <Button type="button" className="flex items-center gap-2" title="ตัวอย่างเอกสาร (ยังไม่เชื่อมจริง)"><FileText className="w-4 h-4"/> เอกสาร</Button>
                  <Button type="button" className="flex items-center gap-2" title="ตัวอย่างส่งแจ้งเตือน (ยังไม่เชื่อมจริง)"><Send className="w-4 h-4"/> แจ้งเตือน</Button>
                </div>
              </form>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <div className="font-medium flex items-center gap-2"><QrCode className="w-4 h-4"/> QR / ใบนำฝากซ่อม</div>
            </CardHeader>
            <CardContent>
              {showQRFor ? (
                <div className="flex flex-col items-center gap-3">
                  <QRCode value={`https://portal.example.com/job/${showQRFor.jobNo}`} size={180} />
                  <div className="text-sm text-gray-700">เลขงาน: <span className="font-medium">{showQRFor.jobNo}</span></div>
                  <div className="flex gap-2">
                    <Button className="flex items-center gap-2"><Printer className="w-4 h-4"/> พิมพ์ใบนำฝากซ่อม</Button>
                    <Button onClick={()=>setShowQRFor(null)} className="">ปิด</Button>
                  </div>
                </div>
              ) : (
                <div className="text-gray-500">ยังไม่มีงานที่เลือก แสดงตัวอย่าง QR เมื่อบันทึกงานใหม่หรือกด "ตัวอย่าง QR"</div>
              )}
            </CardContent>
          </Card>
        </div>

        {/* ===== Kanban ===== */}
        <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
            {STATUSES.map((s) => (
              <div key={s.key} id={s.key}>
                <Column statusKey={s.key} />
              </div>
            ))}
          </div>
        </DndContext>

        <div className="text-xs text-gray-400 mt-6">*ต้นแบบนี้เก็บข้อมูลชั่วคราวในเบราว์เซอร์ (localStorage) เพื่อเดโมการทำงานเท่านั้น</div>
      </div>
    </div>
  );
}
