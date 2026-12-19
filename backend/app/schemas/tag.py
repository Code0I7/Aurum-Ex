from pydantic import BaseModel, ConfigDict, StringConstraints
from typing import Annotated


class TagCreate(BaseModel):
    name: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=50)]


class TagArchive(BaseModel):
    is_archived: bool


class TagRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    is_archived: bool = False
