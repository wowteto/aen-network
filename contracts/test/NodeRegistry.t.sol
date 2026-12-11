// SPDX-License-Identifier: Apache-2.0
pragma solidity ^0.8.24;

import {NodeRegistry} from "../src/NodeRegistry.sol";
import {TestBase} from "./TestBase.sol";

contract NodeRegistryTest is TestBase {
    NodeRegistry internal registry;
    address internal governor = address(0xABCD);

    function setUp() public {
        registry = new NodeRegistry(governor);
    }

    function testCitizenNodeJoinsWithoutApprovalOrStake() public {
        bytes32 nodeId = keccak256("citizen-1");
        registry.applyNode(nodeId, 1, bytes32(0), keccak256("capabilities"), 0, bytes3(0), bytes32(0));
        NodeRegistry.Node memory node = registry.nodeAt(nodeId);
        assertEq(uint256(node.level), 1);
        assertEq(uint256(node.status), 1);
        assertEq(uint256(node.bondMinor), 0);
        assertTrue(node.exists);
    }

    function testValidatorRequiresApprovalAndKey() public {
        bytes32 nodeId = keccak256("validator-1");
        registry.applyNode(nodeId, 3, keccak256("ed25519-key"), keccak256("consensus"), 0, bytes3("USD"), bytes32(0));
        NodeRegistry.Node memory node = registry.nodeAt(nodeId);
        assertEq(uint256(node.status), 0);
        assertTrue(node.publicKeyHash != bytes32(0));

        vm.prank(governor);
        registry.setNodeStatus(nodeId, 1, bytes32(0));
        assertTrue(registry.isActiveValidator(nodeId));
    }

    function testValidatorWithoutKeyReverts() public {
        vm.expectRevert();
        registry.applyNode(keccak256("bad-validator"), 3, bytes32(0), bytes32(0), 0, bytes3(0), bytes32(0));
    }

    function testInvalidLevelReverts() public {
        vm.expectRevert();
        registry.applyNode(keccak256("bad-level"), 9, bytes32(0), bytes32(0), 0, bytes3(0), bytes32(0));
    }

    function testOnlyGovernorCanApprove() public {
        bytes32 nodeId = keccak256("validator-2");
        registry.applyNode(nodeId, 3, keccak256("key"), bytes32(0), 0, bytes3(0), bytes32(0));
        vm.expectRevert();
        registry.setNodeStatus(nodeId, 1, bytes32(0));
    }

    function testBondIsACommitmentNotAFundTransfer() public {
        bytes32 nodeId = keccak256("infra-bond");
        registry.applyNode(nodeId, 4, bytes32(0), bytes32(0), 50000, bytes3("USD"), keccak256("psp-hold-ref"));
        NodeRegistry.Node memory node = registry.nodeAt(nodeId);
        assertEq(uint256(node.bondMinor), 50000);
        assertTrue(node.bondCurrency == bytes3("USD"));
        assertTrue(node.bondReferenceHash != bytes32(0));
        assertEq(address(registry).balance, 0);
    }

    function testCheckpointRequiresQuorumAndGovernor() public {
        bytes32 blockHash = keccak256("block");
        bytes32 root = keccak256("root");
        bytes32 validatorSet = keccak256("validators");

        vm.prank(governor);
        registry.anchorCheckpoint(10, blockHash, root, validatorSet, 2, 2);
        NodeRegistry.Checkpoint memory checkpoint = registry.checkpointAt(10);
        assertTrue(checkpoint.exists);
        assertEq(uint256(checkpoint.signatureCount), 2);

        vm.expectRevert();
        registry.anchorCheckpoint(11, blockHash, root, validatorSet, 1, 2);
    }

    function testNoNativeCoin() public {
        vm.deal(address(this), 1 ether);
        vm.expectRevert();
        payable(address(registry)).transfer(1);
    }

    function testGovernorRotation() public {
        vm.prank(governor);
        registry.setGovernor(address(0xCAFE));
        assertEq(registry.governor(), address(0xCAFE));
    }
}
