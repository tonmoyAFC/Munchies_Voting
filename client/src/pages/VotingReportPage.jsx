// client/src/pages/VotingReportPage.jsx
import React, { useEffect, useState } from "react";
import {
  Card,
  Typography,
  Table,
  Space,
  Button,
  message,
  Modal,
  Tag,
} from "antd";
import { ArrowLeftOutlined, TeamOutlined } from "@ant-design/icons";
import axios from "axios";
import { useNavigate, useParams } from "react-router-dom";

const { Title, Text } = Typography;

const VotingReportPage = () => {
  const { voteId } = useParams();
  const navigate = useNavigate();

  const [loading, setLoading] = useState(false);
  const [reportData, setReportData] = useState(null);

  // 🔹 Voters modal state
  const [votersModalVisible, setVotersModalVisible] = useState(false);
  const [votersModalLoading, setVotersModalLoading] = useState(false);
  const [voterDetails, setVoterDetails] = useState([]);

  const fetchReport = async () => {
    try {
      setLoading(true);
      const res = await axios.get(
        `http://localhost:5000/api/votes/${voteId}/report`
      );
      setReportData(res.data);
    } catch (error) {
      console.error("Fetch vote report error:", error);
      const errorMessage =
        error.response?.data?.message ||
        "Failed to load report. Please go back and try again.";
      message.error(errorMessage);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchReport();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [voteId]);

  const goBack = () => {
    navigate("/voting");
  };

  const formatDateTime = (value) => {
    if (!value) return "-";
    try {
      return new Date(value).toLocaleString();
    } catch {
      return "-";
    }
  };

  const participationRate =
    reportData &&
    reportData.vote &&
    reportData.vote.totalVoters > 0
      ? (reportData.vote.totalBallots / reportData.vote.totalVoters) *
        100
      : 0;

  // 🔹 Open voters modal (moved from VotingManagementPage)
  const openVotersModal = async () => {
    try {
      setVotersModalVisible(true);
      setVotersModalLoading(true);

      const res = await axios.get(
        `http://localhost:5000/api/votes/${voteId}/voters`
      );
      setVoterDetails(res.data.voters || []);
    } catch (error) {
      console.error("Fetch vote voters error:", error);
      const errorMessage =
        error.response?.data?.message ||
        "Failed to load voters for this vote.";
      message.error(errorMessage);
      setVotersModalVisible(false);
      setVoterDetails([]);
    } finally {
      setVotersModalLoading(false);
    }
  };

  const closeVotersModal = () => {
    setVotersModalVisible(false);
    setVoterDetails([]);
  };

  const voterColumns = [
    {
      title: "Name",
      key: "name",
      render: (_, record) => {
        const emp = record.employee;
        return emp ? `${emp.firstName} ${emp.lastName}` : "-";
      },
    },
    {
      title: "Employee ID",
      key: "employeeId",
      render: (_, record) => record.employee?.employeeId || "-",
    },
    {
      title: "Email",
      key: "email",
      render: (_, record) => record.employee?.email || "-",
    },
    {
      title: "Has Voted",
      key: "hasVoted",
      render: (_, record) =>
        record.hasVoted ? (
          <Tag color="green">Yes</Tag>
        ) : (
          <Tag>No</Tag>
        ),
    },
    {
      title: "Voted At",
      key: "votedAt",
      render: (_, record) =>
        record.votedAt ? formatDateTime(record.votedAt) : "-",
    },
  ];

  // Global nominees table columns (overall + per store columns)
  const getGlobalColumns = () => {
    const baseCols = [
      {
        title: "Nominee",
        key: "nominee",
        render: (_, record) =>
          `${record.firstName} ${record.lastName}`,
      },
      {
        title: "Employee ID",
        dataIndex: "employeeId",
        key: "employeeId",
      },
      {
        title: "Total Votes",
        dataIndex: "totalVotes",
        key: "totalVotes",
      },
      {
        title: "Total Points",
        dataIndex: "totalPoints",
        key: "totalPoints",
      },
      {
        title: "Overall %",
        key: "percentage",
        render: (_, record) =>
          `${record.percentage ? record.percentage.toFixed(1) : 0}%`,
      },
    ];

    if (
      !reportData ||
      !reportData.vote ||
      !reportData.vote.locations
    ) {
      return baseCols;
    }

    const locationCols = reportData.vote.locations.map((loc) => ({
      title: loc.name,
      key: `loc-${loc._id}`,
      render: (_, record) => {
        const found =
          (record.votesByLocation || []).find(
            (v) => v.locationId === String(loc._id)
          ) || null;
        return found ? found.votes : 0;
      },
    }));

    return [...baseCols, ...locationCols];
  };

  return (
    <Card
      style={{
        width: 1100,
        maxWidth: "100%",
        boxShadow: "0 2px 8px rgba(0,0,0,0.1)",
      }}
    >
      <div
        style={{
          marginBottom: 16,
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
        }}
      >
        <div>
          <Title level={3} style={{ marginBottom: 0 }}>
            {reportData?.vote?.name || "Vote Report"}
          </Title>
          <Text type="secondary">
            Detailed results by nominee.
          </Text>
        </div>
        <Space>
          <Button
            type="default"
            icon={<TeamOutlined />}
            onClick={openVotersModal}
          >
            Voters
          </Button>
          <Button
            type="link"
            icon={<ArrowLeftOutlined />}
            onClick={goBack}
          >
            Back to Voting Management
          </Button>
        </Space>
      </div>

      {loading && !reportData ? (
        <Text>Loading report...</Text>
      ) : !reportData ? (
        <Text type="secondary">
          No report data available. Please go back and try again.
        </Text>
      ) : (
        <>
          {/* Overall Summary */}
          <Card type="inner" style={{ marginBottom: 16 }}>
            <Space
              direction="vertical"
              style={{ width: "100%" }}
              size={4}
            >
              <Text>
                <strong>Voting window:</strong>{" "}
                {formatDateTime(reportData.vote.startAt)} —{" "}
                {formatDateTime(reportData.vote.endAt)}
              </Text>
              <Text>
                <strong>Total voters allowed:</strong>{" "}
                {reportData.vote.totalVoters}
              </Text>
              <Text>
                <strong>
                  Ballots submitted (employees who voted):
                </strong>{" "}
                {reportData.vote.totalBallots}
              </Text>
              <Text>
                <strong>Total votes (all selections):</strong>{" "}
                {reportData.vote.totalSelections}
              </Text>
              <Text>
                <strong>Participation rate:</strong>{" "}
                {participationRate.toFixed(1)}%
              </Text>
              <Text>
                <strong>Locations:</strong>{" "}
                {reportData.vote.locations
                  .map((loc) => loc.name)
                  .join(", ")}
              </Text>
              <Text>
                <strong>Vote points (weight per vote):</strong>{" "}
                {reportData.vote.votePoints}
              </Text>
            </Space>
          </Card>

          {/* Overall Nominee Breakdown (ONLY table kept) */}
          <Card
            type="inner"
            title="Overall Nominee Breakdown"
            style={{ marginBottom: 16 }}
          >
            <Table
              rowKey="_id"
              columns={getGlobalColumns()}
              dataSource={reportData.nominees || []}
              pagination={false}
            />
          </Card>
        </>
      )}

      {/* Voters Modal (moved here from VotingManagementPage) */}
      <Modal
        title={
          reportData?.vote?.name
            ? `Voters - ${reportData.vote.name}`
            : "Voters"
        }
        open={votersModalVisible}
        onCancel={closeVotersModal}
        footer={null}
        width={700}
      >
        <Table
          rowKey={(record) => record.employee?._id || Math.random()}
          columns={voterColumns}
          dataSource={voterDetails}
          loading={votersModalLoading}
          pagination={false}
          size="middle"
        />
      </Modal>
    </Card>
  );
};

export default VotingReportPage;
