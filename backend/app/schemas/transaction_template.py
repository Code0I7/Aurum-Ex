from pydantic import BaseModel, ConfigDict, Field, field_validator


class TemplateDraft(BaseModel):
    form: dict[str, str | bool]
    categories: list[dict[str, str]] = Field(min_length=1)
    people: list[dict[str, str]]
    items: list[dict]
    tags: list[dict]

    @field_validator("form")
    @classmethod
    def undated_form(cls, form):
        if form.get("type") not in {"expense", "income", "transfer", "external_in", "external_out"}:
            raise ValueError("Invalid transaction type")
        form.pop("date", None)
        return form


class TransactionTemplateData(BaseModel):
    model_config = ConfigDict(from_attributes=True, str_strip_whitespace=False)

    id: str = Field(pattern=r"^[a-zA-Z0-9_-]{1,100}$")
    name: str = Field(min_length=1, max_length=100)
    draft: TemplateDraft
