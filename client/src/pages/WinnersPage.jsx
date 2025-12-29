import React, { useEffect, useState } from "react";
import {
  Card,
  Typography,
  Button,
  Space,
  Tag,
  Modal,
  Descriptions,
  message,
  Select,
} from "antd";
import {
  ArrowLeftOutlined,
  HistoryOutlined,
} from "@ant-design/icons";
import axios from "axios";
import { useNavigate, useSearchParams } from "react-router-dom";

const { Title, Text } = Typography;
const { confirm } = Modal;
const { Option } = Select;

const WinnersPage = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const [allVotes, setAllVotes] = useState([]);
  const [relevantVotes, setRelevantVotes] = useState([]);
  const [loadingVotes, setLoadingVotes] = useState(false);

  const [currentData, setCurrentData] = useState(null);
  const [loadingWinners, setLoadingWinners] = useState(false);
  const [selectedVoteId, setSelectedVoteId] = useState(null);

  const [selectedNominee, setSelectedNominee] = useState(null);
  const [selectedLocation, setSelectedLocation] = useState(null);
  const [statsModalVisible, setStatsModalVisible] = useState(false);

  const voteIdFromQuery = searchParams.get("voteId");

  const fetchCurrentWinners = async (vote) => {
    if (!vote) {
      setCurrentData(null);
      return;
    }

    try {
      setLoadingWinners(true);
      const res = await axios.get(
        `http://localhost:5000/api/votes/${vote._id}/winners`
      );
      setCurrentData(res.data);
    } catch (error) {
      console.error("Fetch winners error:", error);
      const errorMessage =
        error.response?.data?.message ||
        "Failed to load winners for this vote.";
      message.error(errorMessage);
    } finally {
      setLoadingWinners(false);
    }
  };

  const fetchVotes = async (preferredVoteId) => {
    try {
      setLoadingVotes(true);
      const res = await axios.get("http://localhost:5000/api/votes");
      const votes = res.data.votes || [];
      setAllVotes(votes);

      // If a specific voteId is passed (from Voting Management "Winner" button)
      // we prioritise that vote ONLY, regardless of status (active/ended).
      if (preferredVoteId) {
        const target = votes.find((v) => v._id === preferredVoteId);
        if (target) {
          setRelevantVotes([target]);
          setSelectedVoteId(target._id);
          await fetchCurrentWinners(target);
          return;
        }
      }

      // Default behaviour: show only active or ended-with-tie votes
      const relevant = votes.filter(
        (v) =>
          v.isActive ||
          (v.hasEnded && v.hasUnresolvedTie)
      );
      setRelevantVotes(relevant);

      if (relevant.length > 0) {
        const first = relevant[0];
        setSelectedVoteId(first._id);
        await fetchCurrentWinners(first);
      } else {
        setSelectedVoteId(null);
        setCurrentData(null);
      }
    } catch (error) {
      console.error("Fetch votes error:", error);
      const errorMessage =
        error.response?.data?.message ||
        "Failed to load votes for winners.";
      message.error(errorMessage);
    } finally {
      setLoadingVotes(false);
    }
  };

  useEffect(() => {
    fetchVotes(voteIdFromQuery);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [voteIdFromQuery]);

  const handleSelectVote = async (value) => {
    setSelectedVoteId(value);
    const vote = relevantVotes.find((v) => v._id === value);
    if (vote) {
      await fetchCurrentWinners(vote);
    } else {
      setCurrentData(null);
    }
  };

  const goBackDashboard = () => {
    navigate("/dashboard");
  };

  const goHistory = () => {
    navigate("/winners/history");
  };

  const formatDateTime = (value) => {
    if (!value) return "-";
    try {
      return new Date(value).toLocaleString();
    } catch {
      return "-";
    }
  };

  const openStatsModal = (location, nominee) => {
    setSelectedLocation(location);
    setSelectedNominee(nominee);
    setStatsModalVisible(true);
  };

  const closeStatsModal = () => {
    setStatsModalVisible(false);
    setSelectedLocation(null);
    setSelectedNominee(null);
  };

  const handleMarkWinner = (location, nominee) => {
    if (!currentData || !currentData.vote) return;

    if (!currentData.vote.hasEnded) {
      message.warning(
        "Winner can only be announced after the voting cycle has ended."
      );
      return;
    }

    // Only allow manual selection when there is a tie
    if (!location.isTie || !nominee.isTop) {
      message.warning(
        "Manual winner selection is only allowed for nominees in a tie."
      );
      return;
    }

    confirm({
      title: "Confirm winner",
      content: `Announce ${nominee.firstName} ${nominee.lastName} as the official winner for ${location.name} (${location.code})?`,
      okText: "Yes, announce",
      cancelText: "Cancel",
      onOk: async () => {
        try {
          await axios.post(
            `http://localhost:5000/api/votes/${currentData.vote._id}/announce-winner`,
            {
              locationId: location.locationId,
              nomineeId: nominee._id,
            }
          );
          message.success("Winner announced successfully");
          navigate(`/winners/${currentData.vote._id}/official`);
        } catch (error) {
          console.error("Announce winner error:", error);
          const errorMessage =
            error.response?.data?.message ||
            "Failed to announce winner.";
          message.error(errorMessage);
        }
      },
    });
  };

  const renderVoteStatusLabel = (vote) => {
    if (vote.isActive) return "Active";
    if (vote.hasEnded && vote.hasUnresolvedTie)
      return "Ended – tie pending";
    if (vote.hasEnded) return "Ended";
    return "Upcoming";
  };

  const renderLocationCard = (location) => {
    const {
      name,
      code,
      totalVotes,
      topNominees,
      nominees,
      officialWinner,
      isTie,
    } = location;

    const topNames =
      topNominees && topNominees.length > 0
        ? topNominees
            .map((n) => `${n.firstName} ${n.lastName}`)
            .join(", ")
        : null;

    const voteHasEnded = currentData?.vote?.hasEnded;
    const voteIsActive = currentData?.vote?.isActive;

    return (
      <Card
        key={location.locationId}
        type="inner"
        title={`${name} (${code})`}
        style={{ marginBottom: 12 }}
      >
        <Text style={{ display: "block", marginBottom: 8 }}>
          <strong>Total votes in this store:</strong>{" "}
          {totalVotes}
        </Text>

        {topNames ? (
          <Text style={{ display: "block", marginBottom: 8 }}>
            <strong>
              {voteIsActive
                ? "Current leader(s):"
                : "Currently highest votes:"}
            </strong>{" "}
            {topNames}
          </Text>
        ) : (
          <Text
            type="secondary"
            style={{ display: "block", marginBottom: 8 }}
          >
            No votes have been cast in this store yet.
          </Text>
        )}

        {officialWinner && (
          <div style={{ marginBottom: 8 }}>
            <Tag color="green">
              Winner{officialWinner.isAuto ? " (auto)" : ""}
            </Tag>{" "}
            <Text>
              {officialWinner.firstName}{" "}
              {officialWinner.lastName} (
              {officialWinner.employeeId})
            </Text>
          </div>
        )}

        {isTie && voteHasEnded && (
          <Text
            type="warning"
            style={{ display: "block", marginBottom: 4 }}
          >
            Tie detected in this store – choose the official
            winner from the top nominees.
          </Text>
        )}

        <Text
          strong
          style={{ display: "block", marginBottom: 4 }}
        >
          Nominees
        </Text>

        {nominees && nominees.length > 0 ? (
          nominees.map((nominee) => {
            const isOfficial =
              officialWinner &&
              String(officialWinner._id) ===
                String(nominee._id);

            const canMark =
              isTie &&
              voteHasEnded &&
              nominee.isTop &&
              nominee.locationVotes > 0;

            return (
              <div
                key={`${location.locationId}-${nominee._id}`}
                style={{
                  padding: "8px 0",
                  borderTop: "1px solid #f0f0f0",
                }}
              >
                <Space
                  style={{
                    width: "100%",
                    justifyContent: "space-between",
                    alignItems: "flex-start",
                  }}
                >
                  <div>
                    <Space
                      direction="vertical"
                      size={0}
                    >
                      <span>
                        {nominee.isTop && (
                          <Tag
                            color="gold"
                            style={{ marginRight: 4 }}
                          >
                            {voteHasEnded
                              ? "Top votes"
                              : "Current winner"}
                          </Tag>
                        )}
                        <Text strong>
                          {nominee.firstName}{" "}
                          {nominee.lastName}
                        </Text>{" "}
                        <Text type="secondary">
                          ({nominee.employeeId})
                        </Text>
                        {isOfficial && (
                          <Tag
                            color="green"
                            style={{
                              marginLeft: 4,
                            }}
                          >
                            Official winner
                          </Tag>
                        )}
                      </span>
                      <Text type="secondary">
                        Store votes:{" "}
                        <strong>
                          {nominee.locationVotes}
                        </strong>{" "}
                        | Points:{" "}
                        <strong>
                          {nominee.locationPoints}
                        </strong>{" "}
                        | Store %:{" "}
                        <strong>
                          {nominee.locationPercentage.toFixed(
                            1
                          )}
                          %
                        </strong>
                      </Text>
                      <Text type="secondary">
                        Total votes (all stores):{" "}
                        <strong>
                          {nominee.totalVotes}
                        </strong>{" "}
                        | Total points:{" "}
                        <strong>
                          {nominee.totalPoints}
                        </strong>{" "}
                        | Overall %:{" "}
                        <strong>
                          {nominee.overallPercentage.toFixed(
                            1
                          )}
                          %
                        </strong>
                      </Text>
                    </Space>
                  </div>
                  <Space
                    direction="vertical"
                    size={4}
                  >
                    <Button
                      size="small"
                      type="link"
                      onClick={() =>
                        openStatsModal(
                          location,
                          nominee
                        )
                      }
                    >
                      View stats
                    </Button>
                    <Button
                      size="small"
                      type={
                        isOfficial ? "primary" : "default"
                      }
                      disabled={!canMark}
                      onClick={() =>
                        handleMarkWinner(
                          location,
                          nominee
                        )
                      }
                    >
                      {isOfficial
                        ? "Official winner"
                        : "Mark as winner"}
                    </Button>
                  </Space>
                </Space>
              </div>
            );
          })
        ) : (
          <Text type="secondary">
            No nominees found for this store.
          </Text>
        )}

        {!voteHasEnded && (
          <Text
            type="secondary"
            style={{ display: "block", marginTop: 8 }}
          >
            ⚠ You can only finalize winners after the
            voting cycle has ended.
          </Text>
        )}
      </Card>
    );
  };

  const voteTitle =
    currentData && currentData.vote
      ? currentData.vote.name
      : "No vote selected";

  return (
    <>
      <Card
        style={{
          width: "100%",
          maxWidth: 1000,
          margin: "0 auto",
          boxShadow: "0 2px 8px rgba(0,0,0,0.1)",
        }}
      >
        <div
          style={{
            marginBottom: 16,
            display: "flex",
            justifyContent: "space-between",
            alignItems: "flex-start",
            gap: 12,
            flexWrap: "wrap",
          }}
        >
          <div>
            <Title
              level={3}
              style={{ marginBottom: 0 }}
            >
              Winners & Results
            </Title>
            <Text type="secondary">
              View nominees, current leaders, and resolve
              ties by announcing winners.
            </Text>
          </div>

          <Space
            direction="vertical"
            size={8}
            style={{ alignItems: "flex-end" }}
          >
            <Select
              style={{ minWidth: 260 }}
              placeholder="Select a vote"
              value={selectedVoteId || undefined}
              onChange={handleSelectVote}
              disabled={
                loadingVotes ||
                relevantVotes.length === 0
              }
            >
              {relevantVotes.map((v) => (
                <Option key={v._id} value={v._id}>
                  {v.name}{" "}
                  {" ("}
                  {renderVoteStatusLabel(v)}
                  {")"}
                </Option>
              ))}
            </Select>
            <Space wrap>
              <Button
                icon={<HistoryOutlined />}
                onClick={goHistory}
              >
                Winner History
              </Button>
              <Button
                type="link"
                icon={<ArrowLeftOutlined />}
                onClick={goBackDashboard}
              >
                Back to Dashboard
              </Button>
            </Space>
          </Space>
        </div>

        <Card type="inner" style={{ marginBottom: 16 }}>
          {loadingVotes || loadingWinners ? (
            <Text>Loading results...</Text>
          ) : !currentData ? (
            <Text type="secondary">
              No active or tie-pending votes found, or the
              selected vote is not available. Create a vote or
              check Winner History for past winners.
            </Text>
          ) : (
            <>
              <Space
                direction="vertical"
                size={4}
              >
                <Text>
                  <strong>Vote:</strong> {voteTitle}
                </Text>
                <Text>
                  <strong>Voting window:</strong>{" "}
                  {formatDateTime(
                    currentData.vote.startAt
                  )}{" "}
                  —{" "}
                  {formatDateTime(
                    currentData.vote.endAt
                  )}
                </Text>
                <Text>
                  <strong>
                    Vote points (weight per vote):
                  </strong>{" "}
                  {currentData.vote.votePoints}
                </Text>
                <Text>
                  <strong>Status:</strong>{" "}
                  {currentData.vote.isActive
                    ? "Active"
                    : currentData.vote.hasEnded
                    ? "Ended"
                    : "Upcoming"}
                </Text>
              </Space>
            </>
          )}
        </Card>

        {currentData &&
          currentData.locations &&
          currentData.locations.length > 0 && (
            <div>
              {currentData.locations.map((loc) =>
                renderLocationCard(loc)
              )}
            </div>
          )}

        {currentData &&
          currentData.locations &&
          currentData.locations.length === 0 && (
            <Text type="secondary">
              No locations configured for this vote.
            </Text>
          )}
      </Card>

      {/* Stats modal */}
      <Modal
        title={
          selectedNominee && selectedLocation ? (
            <>
              {selectedNominee.firstName}{" "}
              {selectedNominee.lastName} (
              {selectedNominee.employeeId}) –{" "}
              {selectedLocation.name}(
              {selectedLocation.code})
            </>
          ) : (
            "Nominee stats"
          )
        }
        open={statsModalVisible}
        onCancel={closeStatsModal}
        footer={null}
        width={600}
      >
        {selectedNominee && selectedLocation ? (
          <Descriptions
            column={1}
            size="small"
            bordered
          >
            <Descriptions.Item label="Store">
              {selectedLocation.name} (
              {selectedLocation.code})
            </Descriptions.Item>
            <Descriptions.Item label="Store votes">
              {selectedNominee.locationVotes}
            </Descriptions.Item>
            <Descriptions.Item label="Store points">
              {selectedNominee.locationPoints}
            </Descriptions.Item>
            <Descriptions.Item label="Store percentage">
              {selectedNominee.locationPercentage.toFixed(
                1
              )}
              %
            </Descriptions.Item>
            <Descriptions.Item label="Total votes (all stores)">
              {selectedNominee.totalVotes}
            </Descriptions.Item>
            <Descriptions.Item label="Total points (all stores)">
              {selectedNominee.totalPoints}
            </Descriptions.Item>
            <Descriptions.Item label="Overall percentage">
              {selectedNominee.overallPercentage.toFixed(
                1
              )}
              %
            </Descriptions.Item>
          </Descriptions>
        ) : (
          <Text type="secondary">
            No nominee selected.
          </Text>
        )}
      </Modal>
    </>
  );
};

export default WinnersPage;
