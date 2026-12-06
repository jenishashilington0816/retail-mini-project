import React from "react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import Layout from "./components/Layout";
import AboutProject from "./pages/AboutProject";
import ComparativeOutletAnalysis from "./pages/ComparativeOutletAnalysis";
import DatasetManagement from "./pages/DatasetManagement";
import MachineLearningPrediction from "./pages/MachineLearningPrediction";
import OverviewDashboard from "./pages/OverviewDashboard";
import ProductCategoryAnalysis from "./pages/ProductCategoryAnalysis";
import ProductMrpBasket from "./pages/ProductMrpBasket";
import ReportsAndExports from "./pages/ReportsAndExports";
import SalesAnalytics from "./pages/SalesAnalytics";

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<Layout />}>
          <Route index element={<OverviewDashboard />} />
          <Route path="outlets" element={<ComparativeOutletAnalysis />} />
          <Route path="sales-analytics" element={<SalesAnalytics />} />
          <Route path="products-categories" element={<ProductCategoryAnalysis />} />
          <Route path="mrp-basket" element={<ProductMrpBasket />} />
          <Route path="ml-prediction" element={<MachineLearningPrediction />} />
          <Route path="datasets" element={<DatasetManagement />} />
          <Route path="reports" element={<ReportsAndExports />} />
          <Route path="about" element={<AboutProject />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
      </Routes>
    </BrowserRouter>
  );
}
