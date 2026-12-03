from datetime import date
from typing import Literal
from pydantic import BaseModel, Field


class PatientCreate(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    age: int = Field(ge=0, le=120)
    gender: Literal["Female", "Male", "Other"]
    phone: str = Field(min_length=1, max_length=40)
    email: str = Field(default="", max_length=160)
    address: str = Field(default="", max_length=240)
    medicalCondition: str = Field(min_length=1, max_length=200)
    dischargeDate: date
    attendingPhysician: str = Field(min_length=1, max_length=120)
    ward: str = Field(default="", max_length=120)
    status: Literal["Active", "Monitoring", "Recovered", "Discharged"] = "Active"
    emergencyContactName: str = Field(default="", max_length=120)
    emergencyContactPhone: str = Field(default="", max_length=40)
    careSummary: str = Field(default="", max_length=1500)


class PatientUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=120)
    age: int | None = Field(default=None, ge=0, le=120)
    gender: Literal["Female", "Male", "Other"] | None = None
    phone: str | None = Field(default=None, min_length=1, max_length=40)
    email: str | None = Field(default=None, max_length=160)
    address: str | None = Field(default=None, max_length=240)
    medicalCondition: str | None = Field(default=None, min_length=1, max_length=200)
    dischargeDate: date | None = None
    attendingPhysician: str | None = Field(default=None, min_length=1, max_length=120)
    ward: str | None = Field(default=None, max_length=120)
    status: Literal["Active", "Monitoring", "Recovered", "Discharged"] | None = None
    emergencyContactName: str | None = Field(default=None, max_length=120)
    emergencyContactPhone: str | None = Field(default=None, max_length=40)
    careSummary: str | None = Field(default=None, max_length=1500)


class PatientAccountLink(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    phone: str = Field(min_length=1, max_length=40)


class PatientProfileUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=120)
    phone: str | None = Field(default=None, min_length=1, max_length=40)
    address: str | None = Field(default=None, max_length=240)


class PatientDoseStatusUpdate(BaseModel):
    logId: str = Field(min_length=1, max_length=128)
    date: date
    time: str = Field(pattern=r"^\d{2}:\d{2}$")
    status: Literal["Taken", "Missed"]
