from datetime import date
from typing import Literal
from pydantic import BaseModel, Field, field_validator


class MedicineCreate(BaseModel):
    patientId: str = Field(min_length=1, max_length=128)
    medicineName: str = Field(min_length=1, max_length=140)
    dosageInstructions: str = Field(min_length=1, max_length=240)
    frequency: Literal["Once Daily", "Twice Daily", "Three Times Daily", "Every 12 Hours", "As Directed"]
    startDate: date
    endDate: date
    reminderTimings: list[str] = Field(min_length=1, max_length=8)
    notes: str = Field(default="", max_length=500)

    @field_validator("reminderTimings")
    @classmethod
    def validate_timings(cls, values):
        import re
        if any(not re.fullmatch(r"\d{2}:\d{2}", value) or int(value[:2]) > 23 or int(value[3:]) > 59
               for value in values):
            raise ValueError("Reminder timings must use valid 24-hour HH:mm values")
        if len(set(values)) != len(values):
            raise ValueError("Reminder timings must be unique")
        return values


class MedicineUpdate(BaseModel):
    medicineName: str | None = Field(default=None, min_length=1, max_length=140)
    dosageInstructions: str | None = Field(default=None, min_length=1, max_length=240)
    frequency: Literal["Once Daily", "Twice Daily", "Three Times Daily", "Every 12 Hours", "As Directed"] | None = None
    startDate: date | None = None
    endDate: date | None = None
    reminderTimings: list[str] | None = Field(default=None, min_length=1, max_length=8)
    notes: str | None = Field(default=None, max_length=500)


class DoseStatusUpdate(BaseModel):
    logId: str = Field(min_length=1, max_length=128)
    status: Literal["Pending", "Taken", "Missed"]


class AppointmentCreate(BaseModel):
    patientId: str = Field(min_length=1, max_length=128)
    title: str = Field(min_length=1, max_length=160)
    doctorName: str = Field(min_length=1, max_length=120)
    hospitalName: str = Field(default="", max_length=180)
    department: str = Field(min_length=1, max_length=120)
    appointmentDate: date
    appointmentTime: str = Field(pattern=r"^\d{2}:\d{2}$")
    type: Literal["In-Person", "Telehealth", "Lab Review", "Post-Op Check"]
    status: Literal["Upcoming", "Completed", "Cancelled", "Missed"] = "Upcoming"
    notes: str = Field(default="", max_length=600)


class FollowupCreate(BaseModel):
    patientId: str = Field(min_length=1, max_length=128)
    title: str = Field(min_length=1, max_length=200)
    dueDate: date
    assignedStaff: str = Field(min_length=1, max_length=120)
    priority: Literal["High", "Medium", "Low"]
    staffNotes: list[dict] = Field(default_factory=list, max_length=30)


class FollowupUpdate(BaseModel):
    title: str | None = Field(default=None, min_length=1, max_length=200)
    dueDate: date | None = None
    assignedStaff: str | None = Field(default=None, min_length=1, max_length=120)
    priority: Literal["High", "Medium", "Low"] | None = None
    status: Literal["Pending", "Completed"] | None = None
    completedAt: str | None = None
    completedBy: str | None = None
    staffNotes: list[dict] | None = Field(default=None, max_length=30)
