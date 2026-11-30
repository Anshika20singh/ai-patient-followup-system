from pydantic import BaseModel, Field


class AssistanceRequest(BaseModel):
    patientId: str = Field(min_length=1, max_length=128)
    question: str = Field(min_length=1, max_length=1000)

