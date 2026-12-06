"""Pydantic request/response schemas for the Big Mart Retail Analytics FastAPI backend."""

from typing import List, Literal, Optional
from pydantic import BaseModel, Field


class SalesPredictionRequest(BaseModel):
    model_name: Literal["Random Forest", "XGBoost", "Linear Regression"] = Field(
        default="Random Forest",
        description="Trained regression model to run inference with",
    )
    Item_Identifier: str = Field(default="FDA15", min_length=1, description="Big Mart SKU identifier")
    Item_Weight: Optional[float] = Field(
        default=None, ge=0, description="Item weight (optional; imputed from train stats if omitted)"
    )
    Item_Fat_Content: str = Field(default="Low Fat")
    Item_Visibility: float = Field(default=0.05, ge=0.0, le=1.0)
    Item_Type: str = Field(default="Dairy")
    Item_MRP: float = Field(..., gt=0, description="Maximum Retail Price (not verified selling price)")
    Outlet_Identifier: str = Field(default="OUT049")
    Outlet_Establishment_Year: int = Field(default=1999, ge=1900, le=2030)
    Outlet_Size: Optional[str] = Field(default="Medium")
    Outlet_Location_Type: str = Field(default="Tier 1")
    Outlet_Type: str = Field(default="Supermarket Type1")


class SalesPredictionResponse(BaseModel):
    model_used: str
    target_column: str
    predicted_sales: float
    currency: str = "INR"
    note: str


class OutletBasketItemRequest(BaseModel):
    sku_code: str = Field(..., min_length=1, description="Big Mart Item_Identifier")
    quantity: float = Field(default=1.0, gt=0, description="Units in estimated MRP basket")


class OutletBasketRequest(BaseModel):
    items: List[OutletBasketItemRequest] = Field(..., min_length=1)
